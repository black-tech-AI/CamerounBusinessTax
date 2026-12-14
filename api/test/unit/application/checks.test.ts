import { CreateBusiness } from "../../../src/application/use-cases/business/create-business";
import { UpdateBusiness } from "../../../src/application/use-cases/business/update-business";
import { ListAlerts, RunChecks } from "../../../src/application/use-cases/checks/checks";
import { CloseFiscalYear, GenerateDsf, GetDsf, ReopenFiscalYear } from "../../../src/application/use-cases/checks/dsf";
import { ExportDsf } from "../../../src/application/use-cases/checks/export-dsf";
import { CreateOperation } from "../../../src/application/use-cases/operations/create-operation";
import { AddReceipt } from "../../../src/application/use-cases/operations/receipts";
import { CancelOperation } from "../../../src/application/use-cases/operations/update-operation";
import { createUser } from "../../../src/domain/auth/user";
import { expectDomainErrorAsync } from "../../support/assertions";
import { NOW, purchaseInput, saleInput } from "../../support/factories";
import {
  FakeClock,
  InMemoryAlerts,
  InMemoryBusinesses,
  InMemoryCategories,
  InMemoryCustomers,
  InMemoryDsf,
  InMemoryExportStorage,
  InMemoryFiscalYears,
  InMemoryOperations,
  InMemoryReceiptStorage,
  InMemoryUsers,
  SequentialIds,
} from "../../support/in-memory";

const OWNER = "owner-1";
const OTHER = "owner-2";

async function setup() {
  const users = new InMemoryUsers();
  const businesses = new InMemoryBusinesses();
  const fiscalYears = new InMemoryFiscalYears();
  const operations = new InMemoryOperations();
  const categories = new InMemoryCategories();
  const customers = new InMemoryCustomers();
  const alerts = new InMemoryAlerts();
  const storage = new InMemoryReceiptStorage();
  const ids = new SequentialIds();
  const clock = new FakeClock();
  await users.save(createUser({ id: OWNER, phone: "+237650000001", now: NOW }));
  await users.save(createUser({ id: OTHER, phone: "+237650000002", now: NOW }));

  const base = { users, businesses, fiscalYears, operations, categories, customers, alerts, storage, ids, clock };
  const created = await new CreateBusiness(base).execute({
    ownerId: OWNER,
    business: { name: "Boutique", activityType: "Commerce" },
  });
  const other = await new CreateBusiness(base).execute({
    ownerId: OTHER,
    business: { name: "Boutique", activityType: "Commerce" },
  });

  const ref = { ownerId: OWNER, businessId: created.business.id, fiscalYearId: created.fiscalYear.id };
  const createOp = new CreateOperation(base);
  return {
    ...base,
    ref,
    otherRef: { ownerId: OTHER, businessId: other.business.id, fiscalYearId: other.fiscalYear.id },
    run: new RunChecks(base),
    list: new ListAlerts(base),
    updateBusiness: new UpdateBusiness(base),
    cancel: new CancelOperation(base),
    addReceipt: new AddReceipt(base),
    add: (operationId: string, operation: Parameters<CreateOperation["execute"]>[0]["operation"]) =>
      createOp.execute({ ...ref, operationId, operation }),
    setTaxpayerNumber: () =>
      new UpdateBusiness(base).execute({
        ownerId: OWNER,
        businessId: created.business.id,
        patch: { taxpayerNumber: "M012345678901A" },
      }),
  };
}

describe("RunChecks (UC10)", () => {
  it("refuses to run on a year without operations", async () => {
    const { run, ref } = await setup();
    await expectDomainErrorAsync(() => run.execute(ref), "NO_OPERATIONS_TO_CHECK");
  });

  it("blocks the year while the taxpayer number or a category is missing, and lists the blocking alerts first", async () => {
    const { run, add, ref } = await setup();
    await add("op-0000001", saleInput());
    await add("op-0000002", purchaseInput({ categoryCode: null }));

    const result = await run.execute(ref);

    expect(result.fiscalYearStatus).toBe("BLOCKED");
    expect(result.summary.blocking).toBe(2); // taxpayer number + category
    expect(result.summary.warnings).toBe(1); // purchase without receipt
    expect(result.alerts.map((alert) => alert.severity)).toEqual(["BLOCKING", "BLOCKING", "WARNING"]);
    expect(result.alerts.map((alert) => alert.code)).toContain("MISSING_TAXPAYER_NUMBER");
  });

  it("makes the year READY once every blocking problem is fixed, keeping warnings", async () => {
    const { run, add, ref, setTaxpayerNumber } = await setup();
    await add("op-0000001", purchaseInput());
    await setTaxpayerNumber();

    const result = await run.execute(ref);

    expect(result.fiscalYearStatus).toBe("READY");
    expect(result.summary).toEqual({ blocking: 0, warnings: 1 });
  });

  it("resolves the alerts that disappeared and moves from BLOCKED to READY on the next run", async () => {
    const { run, list, add, cancel, ref, setTaxpayerNumber } = await setup();
    await add("op-0000001", purchaseInput({ categoryCode: null }));
    expect((await run.execute(ref)).fiscalYearStatus).toBe("BLOCKED");

    await setTaxpayerNumber();
    await cancel.execute({ ownerId: OWNER, businessId: ref.businessId, operationId: "op-0000001" });
    await add("op-0000002", purchaseInput());
    const second = await run.execute(ref);

    expect(second.fiscalYearStatus).toBe("READY");
    const all = await list.execute({ ...ref, includeResolved: true });
    expect(all.alerts.some((alert) => alert.resolved)).toBe(true);
    expect((await list.execute(ref)).alerts.every((alert) => !alert.resolved)).toBe(true);
  });

  it("keeps the creation date of an alert that is still there", async () => {
    const { run, add, ref, clock } = await setup();
    await add("op-0000001", purchaseInput({ categoryCode: null }));
    const first = await run.execute(ref);
    clock.advance(86_400_000);
    const second = await run.execute(ref);
    const key = (alerts: typeof first.alerts) => alerts.find((alert) => alert.code === "MISSING_CATEGORY")?.createdAt;
    expect(key(second.alerts)).toBe(key(first.alerts));
  });

  it("goes back to IN_PREPARATION after a change, so the checks must be run again", async () => {
    const { run, add, ref, fiscalYears, setTaxpayerNumber } = await setup();
    await add("op-0000001", purchaseInput());
    await setTaxpayerNumber();
    await run.execute(ref);
    await add("op-0000002", saleInput());
    expect((await fiscalYears.find(OWNER, ref.businessId, ref.fiscalYearId))?.status).toBe("IN_PREPARATION");
  });

  it("flags a receipt-less purchase as a warning that a receipt then removes", async () => {
    const { run, add, addReceipt, storage, ref, setTaxpayerNumber } = await setup();
    await add("op-0000001", purchaseInput());
    await setTaxpayerNumber();
    expect((await run.execute(ref)).summary.warnings).toBe(1);

    const path = `users/${OWNER}/receipts/photo-0001.jpg`;
    storage.files.set(path, { contentType: "image/jpeg", sizeBytes: 1000 });
    await addReceipt.execute({
      ownerId: OWNER,
      businessId: ref.businessId,
      operationId: "op-0000001",
      storagePath: path,
    });
    expect((await run.execute(ref)).summary.warnings).toBe(0);
  });

  it("does not touch another account's fiscal year", async () => {
    const { run, otherRef } = await setup();
    await expectDomainErrorAsync(() => run.execute({ ...otherRef, ownerId: OWNER }), "BUSINESS_NOT_FOUND");
  });
});

describe("ListAlerts (UC11)", () => {
  it("is empty before any run", async () => {
    const { list, ref } = await setup();
    expect(await list.execute(ref)).toEqual({ summary: { blocking: 0, warnings: 0 }, alerts: [] });
  });

  it("refuses an unknown fiscal year and another account's business", async () => {
    const { list, ref, otherRef } = await setup();
    await expectDomainErrorAsync(() => list.execute({ ...ref, fiscalYearId: "missing-year" }), "FISCAL_YEAR_NOT_FOUND");
    await expectDomainErrorAsync(() => list.execute({ ...otherRef, ownerId: OWNER }), "BUSINESS_NOT_FOUND");
  });
});

describe("DSF (UC12)", () => {
  async function ready() {
    const ctx = await setup();
    await ctx.add("op-0000001", saleInput());
    await ctx.add("op-0000002", purchaseInput());
    await ctx.setTaxpayerNumber();
    const checks = await ctx.run.execute(ctx.ref);
    expect(checks.fiscalYearStatus).toBe("READY");
    const base = {
      businesses: ctx.businesses,
      fiscalYears: ctx.fiscalYears,
      operations: ctx.operations,
      categories: ctx.categories,
      alerts: ctx.alerts,
      dsf: new InMemoryDsf(),
      clock: ctx.clock,
    };
    return {
      ...ctx,
      dsf: base.dsf,
      generate: new GenerateDsf(base),
      get: new GetDsf(base),
      reopen: new ReopenFiscalYear(base),
      close: new CloseFiscalYear(base),
    };
  }

  it("generates the statement of a READY year with the mention, and moves the year to GENERATED", async () => {
    const { generate, ref, fiscalYears } = await ready();
    const { statement, fiscalYearStatus } = await generate.execute(ref);

    expect(fiscalYearStatus).toBe("GENERATED");
    expect(statement.mention).toBe("Document préparatoire, non transmis à l'administration");
    expect(statement.identification.taxpayerNumber).toBe("M012345678901A");
    expect(statement.incomeStatement.totalRevenue).toBeGreaterThan(0);
    expect(statement.incomeStatement.result).toBe(
      statement.incomeStatement.totalRevenue -
        statement.incomeStatement.totalPurchases -
        statement.incomeStatement.totalExpenses,
    );
    expect((await fiscalYears.find(OWNER, ref.businessId, ref.fiscalYearId))?.status).toBe("GENERATED");
  });

  it("returns the stored statement unchanged, and refuses before generation", async () => {
    const { generate, get, ref } = await ready();
    await expectDomainErrorAsync(() => get.execute(ref), "DSF_NOT_FOUND");
    const { statement } = await generate.execute(ref);
    expect((await get.execute(ref)).statement).toEqual(statement);
  });

  it("refuses a year that is not READY", async () => {
    const { generate, add, ref } = await ready();
    await add("op-0000003", saleInput()); // back to IN_PREPARATION
    await expectDomainErrorAsync(() => generate.execute(ref), "DSF_NOT_READY");
  });

  it("refuses, and sends the year back, when a blocking problem appeared since the last check", async () => {
    const { generate, ref, businesses, fiscalYears } = await ready();
    const business = await businesses.find(OWNER, ref.businessId);
    await businesses.save({ ...business!, taxpayerNumber: null });

    await expectDomainErrorAsync(() => generate.execute(ref), "BLOCKING_ALERTS_OPEN");
    expect((await fiscalYears.find(OWNER, ref.businessId, ref.fiscalYearId))?.status).toBe("BLOCKED");
  });

  it("cannot be generated twice without reopening; reopening allows a corrected version", async () => {
    const { generate, reopen, run, ref } = await ready();
    await generate.execute(ref);
    await expectDomainErrorAsync(() => generate.execute(ref), "DSF_NOT_READY");

    expect((await reopen.execute(ref)).fiscalYearStatus).toBe("IN_PREPARATION");
    expect((await run.execute(ref)).fiscalYearStatus).toBe("READY");
    expect((await generate.execute(ref)).fiscalYearStatus).toBe("GENERATED");
  });

  it("only reopens a generated year and only closes an exported one", async () => {
    const { reopen, close, generate, ref } = await ready();
    await expectDomainErrorAsync(() => reopen.execute(ref), "REOPEN_NOT_ALLOWED");
    await generate.execute(ref);
    await expectDomainErrorAsync(() => close.execute(ref), "EXPORT_REQUIRED_BEFORE_CLOSING");
  });

  it("does not let another account read or generate the statement", async () => {
    const { generate, get, otherRef } = await ready();
    await expectDomainErrorAsync(() => generate.execute({ ...otherRef, ownerId: OWNER }), "BUSINESS_NOT_FOUND");
    await expectDomainErrorAsync(() => get.execute({ ...otherRef, ownerId: OWNER }), "BUSINESS_NOT_FOUND");
  });
});

describe("ExportDsf (UC13)", () => {
  async function generated() {
    const ctx = await setup();
    await ctx.add("op-0000001", saleInput());
    await ctx.add("op-0000002", purchaseInput());
    await ctx.setTaxpayerNumber();
    await ctx.run.execute(ctx.ref);
    const dsf = new InMemoryDsf();
    const base = {
      businesses: ctx.businesses,
      fiscalYears: ctx.fiscalYears,
      operations: ctx.operations,
      categories: ctx.categories,
      alerts: ctx.alerts,
      dsf,
      clock: ctx.clock,
    };
    const generate = new GenerateDsf(base);
    const storage = new InMemoryExportStorage();
    const generator = {
      pdf: async () => new Uint8Array([37, 80, 68, 70]),
      excel: async () => new Uint8Array([80, 75]),
    };
    const exportDsf = new ExportDsf({ ...base, generator, storage });
    return {
      ...ctx,
      generate,
      exportDsf,
      storage,
      reopen: new ReopenFiscalYear(base),
      close: new CloseFiscalYear(base),
    };
  }

  it("refuses until the DSF is generated", async () => {
    const { exportDsf, ref } = await generated();
    await expectDomainErrorAsync(() => exportDsf.execute({ ...ref, format: "PDF" }), "DSF_NOT_GENERATED");
  });

  it("stores the PDF in the owner's export folder, returns a temporary link and marks the year EXPORTED", async () => {
    const { exportDsf, generate, storage, fiscalYears, ref } = await generated();
    await generate.execute(ref);

    const result = await exportDsf.execute({ ...ref, format: "PDF" });

    expect(result).toMatchObject({
      fiscalYearStatus: "EXPORTED",
      format: "PDF",
      contentType: "application/pdf",
      expiresInSeconds: 600,
    });
    expect(result.fileName).toMatch(/^DSF-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.pdf$/);
    const path = `users/${OWNER}/exports/${ref.fiscalYearId}/${result.fileName}`;
    expect(storage.files.get(path)?.contentType).toBe("application/pdf");
    expect(result.downloadUrl).toContain(path);
    expect((await fiscalYears.find(OWNER, ref.businessId, ref.fiscalYearId))?.status).toBe("EXPORTED");
  });

  it("can export the Excel file too, and export again", async () => {
    const { exportDsf, generate, storage, ref } = await generated();
    await generate.execute(ref);
    await exportDsf.execute({ ...ref, format: "PDF" });
    const excel = await exportDsf.execute({ ...ref, format: "EXCEL" });
    expect(excel.fileName.endsWith(".xlsx")).toBe(true);
    expect(excel.contentType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(storage.files.size).toBe(2);
    expect((await exportDsf.execute({ ...ref, format: "PDF" })).fiscalYearStatus).toBe("EXPORTED");
  });

  it("refuses to export a reopened year, whose stored DSF is out of date", async () => {
    const { exportDsf, generate, reopen, ref } = await generated();
    await generate.execute(ref);
    await reopen.execute(ref);
    await expectDomainErrorAsync(() => exportDsf.execute({ ...ref, format: "PDF" }), "DSF_NOT_GENERATED");
  });

  it("closes an exported year, which can still be downloaded again", async () => {
    const { exportDsf, generate, close, ref } = await generated();
    await generate.execute(ref);
    await exportDsf.execute({ ...ref, format: "PDF" });
    expect((await close.execute(ref)).fiscalYearStatus).toBe("CLOSED");
    expect((await exportDsf.execute({ ...ref, format: "EXCEL" })).fiscalYearStatus).toBe("CLOSED");
  });

  it("does not export another account's DSF", async () => {
    const { exportDsf, otherRef } = await generated();
    await expectDomainErrorAsync(
      () => exportDsf.execute({ ...otherRef, ownerId: OWNER, format: "PDF" }),
      "BUSINESS_NOT_FOUND",
    );
  });
});
