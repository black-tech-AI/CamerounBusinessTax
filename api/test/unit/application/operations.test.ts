import { CreateBusiness } from "../../../src/application/use-cases/business/create-business";
import {
  ArchiveCategory,
  CreateCategory,
  ListCategories,
  RenameCategory,
} from "../../../src/application/use-cases/operations/categories";
import { CreateOperation } from "../../../src/application/use-cases/operations/create-operation";
import { GetDashboard, GetOperation, ListOperations } from "../../../src/application/use-cases/operations/queries";
import {
  AddReceipt,
  RemoveReceipt,
  RequestReceiptUpload,
} from "../../../src/application/use-cases/operations/receipts";
import { CancelOperation, UpdateOperation } from "../../../src/application/use-cases/operations/update-operation";
import { createUser } from "../../../src/domain/auth/user";
import { OperationInput } from "../../../src/domain/operations/operation";
import { expectDomainErrorAsync } from "../../support/assertions";
import { expenseInput, NOW, purchaseInput, saleInput } from "../../support/factories";
import {
  FakeClock,
  InMemoryBusinesses,
  InMemoryCategories,
  InMemoryCustomers,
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
  const storage = new InMemoryReceiptStorage();
  const ids = new SequentialIds();
  const clock = new FakeClock();
  await users.save(createUser({ id: OWNER, phone: "+237650000001", now: NOW }));
  await users.save(createUser({ id: OTHER, phone: "+237650000002", now: NOW }));

  const base = { users, businesses, fiscalYears, operations, categories, customers, storage, ids, clock };
  const createBusiness = new CreateBusiness(base);
  const a = await createBusiness.execute({ ownerId: OWNER, business: { name: "Boutique", activityType: "Commerce" } });
  const b = await createBusiness.execute({ ownerId: OTHER, business: { name: "Boutique", activityType: "Commerce" } });

  return {
    ...base,
    businessId: a.business.id,
    fiscalYearId: a.fiscalYear.id,
    otherBusinessId: b.business.id,
    create: new CreateOperation(base),
    update: new UpdateOperation(base),
    cancel: new CancelOperation(base),
    get: new GetOperation(base),
    list: new ListOperations(base),
    dashboard: new GetDashboard(base),
    addReceipt: new AddReceipt(base),
    removeReceipt: new RemoveReceipt(base),
    requestUpload: new RequestReceiptUpload({ storage, ids: base.ids }),
    listCategories: new ListCategories(base),
    createCategory: new CreateCategory(base),
    renameCategory: new RenameCategory(base),
    archiveCategory: new ArchiveCategory(base),
  };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

const record = (ctx: Ctx, operationId: string, operation: OperationInput, extra: { mutationId?: string } = {}) =>
  ctx.create.execute({
    ownerId: OWNER,
    businessId: ctx.businessId,
    fiscalYearId: ctx.fiscalYearId,
    operationId,
    operation,
    ...extra,
  });

const photo = (owner = OWNER, name = "photo0001.jpg") => `users/${owner}/receipts/${name}`;

describe("CreateOperation (UC4, UC5)", () => {
  it("records a sale, links its customer, and puts the fiscal year in preparation", async () => {
    const ctx = await setup();
    const result = await record(ctx, "op-0000001", saleInput({ customerName: "Mme Ngo", customerPhone: "650123456" }));

    expect(result.operation).toMatchObject({
      id: "op-0000001",
      type: "SALE",
      amount: 30000,
      status: "ACTIVE",
      version: 1,
    });
    expect(result.fiscalYearStatus).toBe("IN_PREPARATION");
    expect(await ctx.operations.find(OWNER, ctx.businessId, "op-0000001")).toEqual(result.operation);
    expect((await ctx.fiscalYears.find(OWNER, ctx.businessId, ctx.fiscalYearId))?.status).toBe("IN_PREPARATION");

    const [customer] = await ctx.customers.list(OWNER, ctx.businessId);
    expect(customer).toMatchObject({ name: "Mme Ngo", phone: "650123456" });
    expect(result.operation).toMatchObject({ customerId: customer.id });
  });

  it("records purchases and expenses", async () => {
    const ctx = await setup();
    expect((await record(ctx, "op-0000002", purchaseInput())).operation).toMatchObject({
      type: "PURCHASE",
      amount: 12000,
    });
    expect((await record(ctx, "op-0000003", expenseInput())).operation).toMatchObject({
      type: "EXPENSE",
      amount: 8000,
    });
  });

  it("is idempotent: sending the same operation again returns it without a duplicate", async () => {
    const ctx = await setup();
    const first = await record(ctx, "op-0000001", saleInput({ customerName: "Mme Ngo" }), { mutationId: "m1" });
    const again = await record(ctx, "op-0000001", saleInput({ customerName: "Mme Ngo" }), { mutationId: "m1" });

    expect(again.operation).toEqual(first.operation);
    expect(ctx.operations.store.size).toBe(1);
    expect(await ctx.customers.list(OWNER, ctx.businessId)).toHaveLength(1);
  });

  it("reuses one customer record for the same name, completing a missing phone", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput({ customerName: "Éléonore" }));
    await record(ctx, "op-0000002", saleInput({ customerName: " eleonore ", customerPhone: "650123456" }));

    const customers = await ctx.customers.list(OWNER, ctx.businessId);
    expect(customers).toHaveLength(1);
    expect(customers[0].phone).toBe("650123456");
  });

  it("creates no customer for an invalid sale", async () => {
    const ctx = await setup();
    await expectDomainErrorAsync(
      () => record(ctx, "op-0000001", saleInput({ customerName: "Mme Ngo", quantity: 0 })),
      "INVALID_QUANTITY",
    );
    expect(await ctx.customers.list(OWNER, ctx.businessId)).toHaveLength(0);
    expect(ctx.operations.store.size).toBe(0);
  });

  it("refuses a reused identifier that belongs to another fiscal year", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput());
    const secondYear = await ctx.fiscalYears.list(OWNER, ctx.businessId);
    await ctx.fiscalYears.save(OWNER, {
      ...secondYear[0],
      id: "fy-other",
      startDate: "2027-01-01",
      endDate: "2027-12-31",
    });

    await expectDomainErrorAsync(
      () =>
        ctx.create.execute({
          ownerId: OWNER,
          businessId: ctx.businessId,
          fiscalYearId: "fy-other",
          operationId: "op-0000001",
          operation: saleInput({ date: "2027-02-01" }),
        }),
      "OPERATION_ID_IN_USE",
    );
  });

  it("validates the identifier, the fiscal year and the content", async () => {
    const ctx = await setup();
    await expectDomainErrorAsync(() => record(ctx, "short", saleInput()), "INVALID_ID");
    await expectDomainErrorAsync(() => record(ctx, "bad id with spaces", saleInput()), "INVALID_ID");
    await expectDomainErrorAsync(
      () =>
        ctx.create.execute({
          ownerId: OWNER,
          businessId: ctx.businessId,
          fiscalYearId: "nope",
          operationId: "op-0000001",
          operation: saleInput(),
        }),
      "FISCAL_YEAR_NOT_FOUND",
    );
    await expectDomainErrorAsync(
      () => record(ctx, "op-0000001", saleInput({ date: "2031-01-01" })),
      "DATE_OUTSIDE_FISCAL_YEAR",
    );
    await expectDomainErrorAsync(
      () => record(ctx, "op-0000001", expenseInput({ categoryCode: "701" })),
      "CATEGORY_TYPE_MISMATCH",
    );
  });

  it("refuses to record in a closed fiscal year", async () => {
    const ctx = await setup();
    const year = (await ctx.fiscalYears.find(OWNER, ctx.businessId, ctx.fiscalYearId))!;
    await ctx.fiscalYears.save(OWNER, { ...year, status: "CLOSED" });
    await expectDomainErrorAsync(() => record(ctx, "op-0000001", saleInput()), "FISCAL_YEAR_CLOSED");
  });

  it("keeps businesses and accounts apart", async () => {
    const ctx = await setup();
    await expectDomainErrorAsync(
      () =>
        ctx.create.execute({
          ownerId: OTHER,
          businessId: ctx.businessId,
          fiscalYearId: ctx.fiscalYearId,
          operationId: "op-0000001",
          operation: saleInput(),
        }),
      "BUSINESS_NOT_FOUND",
    );
    // The same identifier can exist in two accounts without colliding.
    await record(ctx, "op-0000001", saleInput());
    const other = await ctx.fiscalYears.list(OTHER, ctx.otherBusinessId);
    await expect(
      ctx.create.execute({
        ownerId: OTHER,
        businessId: ctx.otherBusinessId,
        fiscalYearId: other[0].id,
        operationId: "op-0000001",
        operation: saleInput(),
      }),
    ).resolves.toBeDefined();
  });

  it("accepts a custom category and refuses an archived one", async () => {
    const ctx = await setup();
    const custom = await ctx.createCategory.execute({
      ownerId: OWNER,
      businessId: ctx.businessId,
      label: "Sacs",
      type: "PURCHASE",
      accountCode: "608",
    });
    await expect(record(ctx, "op-0000001", purchaseInput({ categoryCode: custom.code }))).resolves.toBeDefined();

    await ctx.archiveCategory.execute({ ownerId: OWNER, businessId: ctx.businessId, categoryCode: custom.code });
    await expectDomainErrorAsync(
      () => record(ctx, "op-0000002", purchaseInput({ categoryCode: custom.code })),
      "INVALID_CATEGORY",
    );
  });
});

describe("UpdateOperation, CancelOperation (UC7)", () => {
  it("edits an operation and raises its version", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput());
    const result = await ctx.update.execute({
      ownerId: OWNER,
      businessId: ctx.businessId,
      operationId: "op-0000001",
      operation: saleInput({ quantity: 5 }),
      mutationId: "m2",
    });
    expect(result.operation).toMatchObject({ amount: 75000, version: 2, lastMutationId: "m2" });
  });

  it("ignores a replayed update", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput());
    const input = {
      ownerId: OWNER,
      businessId: ctx.businessId,
      operationId: "op-0000001",
      operation: saleInput({ quantity: 5 }),
      mutationId: "m2",
    };
    await ctx.update.execute(input);
    const replay = await ctx.update.execute(input);
    expect(replay.operation.version).toBe(2);
  });

  it("sends the fiscal year back to preparation after a change", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput());
    const year = (await ctx.fiscalYears.find(OWNER, ctx.businessId, ctx.fiscalYearId))!;
    await ctx.fiscalYears.save(OWNER, { ...year, status: "READY" });

    const result = await ctx.update.execute({
      ownerId: OWNER,
      businessId: ctx.businessId,
      operationId: "op-0000001",
      operation: saleInput({ quantity: 3 }),
    });
    expect(result.fiscalYearStatus).toBe("IN_PREPARATION");
    expect((await ctx.fiscalYears.find(OWNER, ctx.businessId, ctx.fiscalYearId))?.status).toBe("IN_PREPARATION");
  });

  it("refuses an unknown operation, a type change and another account's operation", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput());
    const base = { ownerId: OWNER, businessId: ctx.businessId };
    await expectDomainErrorAsync(
      () => ctx.update.execute({ ...base, operationId: "op-9999999", operation: saleInput() }),
      "OPERATION_NOT_FOUND",
    );
    await expectDomainErrorAsync(
      () => ctx.update.execute({ ...base, operationId: "op-0000001", operation: expenseInput() }),
      "OPERATION_TYPE_CANNOT_CHANGE",
    );
    // Lookups are scoped by account, so another account's operation simply does not exist for it.
    const before = await ctx.operations.find(OWNER, ctx.businessId, "op-0000001");
    const foreign = { ownerId: OTHER, businessId: ctx.businessId, operationId: "op-0000001" };
    await expectDomainErrorAsync(
      () => ctx.update.execute({ ...foreign, operation: saleInput({ quantity: 9 }) }),
      "OPERATION_NOT_FOUND",
    );
    await expectDomainErrorAsync(() => ctx.cancel.execute(foreign), "OPERATION_NOT_FOUND");
    expect(await ctx.operations.find(OWNER, ctx.businessId, "op-0000001")).toEqual(before);
  });

  it("cancels once, keeps the operation on record, and repeating is harmless", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput());
    const input = { ownerId: OWNER, businessId: ctx.businessId, operationId: "op-0000001", reason: "erreur" };
    const first = await ctx.cancel.execute(input);
    expect(first.operation).toMatchObject({ status: "CANCELLED", cancelReason: "erreur", version: 2 });

    ctx.clock.advance(5000);
    const second = await ctx.cancel.execute(input);
    expect(second.operation).toEqual(first.operation);
    expect(
      await ctx.get.execute({ ownerId: OWNER, businessId: ctx.businessId, operationId: "op-0000001" }),
    ).toMatchObject({ status: "CANCELLED" });
  });

  it("refuses to edit a cancelled operation", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput());
    await ctx.cancel.execute({ ownerId: OWNER, businessId: ctx.businessId, operationId: "op-0000001" });
    await expectDomainErrorAsync(
      () =>
        ctx.update.execute({
          ownerId: OWNER,
          businessId: ctx.businessId,
          operationId: "op-0000001",
          operation: saleInput(),
        }),
      "OPERATION_CANCELLED",
    );
  });
});

describe("receipts (UC6)", () => {
  const ref = (ctx: Ctx) => ({ ownerId: OWNER, businessId: ctx.businessId, operationId: "op-0000001" });

  it("attaches an uploaded photo using the type and size Storage reports", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", purchaseInput());
    ctx.storage.files.set(photo(), { contentType: "image/png", sizeBytes: 4096 });

    const result = await ctx.addReceipt.execute({ ...ref(ctx), storagePath: photo() });
    expect(result.operation.receipts).toEqual([
      { id: "photo0001", storagePath: photo(), contentType: "image/png", sizeBytes: 4096, addedAt: NOW },
    ]);
  });

  it("is idempotent for the same photo", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", purchaseInput());
    ctx.storage.files.set(photo(), { contentType: "image/jpeg", sizeBytes: 1000 });
    const first = await ctx.addReceipt.execute({ ...ref(ctx), storagePath: photo() });
    const again = await ctx.addReceipt.execute({ ...ref(ctx), storagePath: photo() });
    expect(again.operation).toEqual(first.operation);
    expect(again.operation.version).toBe(2);
  });

  it("refuses a photo that was never uploaded, one in another account's folder, and a wrong type or size", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", purchaseInput());

    await expectDomainErrorAsync(
      () => ctx.addReceipt.execute({ ...ref(ctx), storagePath: photo() }),
      "RECEIPT_NOT_UPLOADED",
    );

    ctx.storage.files.set(photo(OTHER), { contentType: "image/jpeg", sizeBytes: 1000 });
    await expectDomainErrorAsync(
      () => ctx.addReceipt.execute({ ...ref(ctx), storagePath: photo(OTHER) }),
      "INVALID_RECEIPT_PATH",
    );

    ctx.storage.files.set(photo(OWNER, "script001.jpg"), { contentType: "text/html", sizeBytes: 1000 });
    await expectDomainErrorAsync(
      () => ctx.addReceipt.execute({ ...ref(ctx), storagePath: photo(OWNER, "script001.jpg") }),
      "INVALID_RECEIPT_TYPE",
    );

    ctx.storage.files.set(photo(OWNER, "huge00001.jpg"), { contentType: "image/jpeg", sizeBytes: 9 * 1024 * 1024 });
    await expectDomainErrorAsync(
      () => ctx.addReceipt.execute({ ...ref(ctx), storagePath: photo(OWNER, "huge00001.jpg") }),
      "RECEIPT_TOO_LARGE",
    );
  });

  it("removes a receipt and deletes its photo", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", purchaseInput());
    ctx.storage.files.set(photo(), { contentType: "image/jpeg", sizeBytes: 1000 });
    await ctx.addReceipt.execute({ ...ref(ctx), storagePath: photo() });

    const result = await ctx.removeReceipt.execute({ ...ref(ctx), receiptId: "photo0001" });
    expect(result.operation.receipts).toEqual([]);
    expect(ctx.storage.removed).toEqual([photo()]);
    await expectDomainErrorAsync(
      () => ctx.removeReceipt.execute({ ...ref(ctx), receiptId: "photo0001" }),
      "RECEIPT_NOT_FOUND",
    );
  });
});

describe("ListOperations, GetDashboard (UC7, UC8)", () => {
  async function filled() {
    const ctx = await setup();
    await record(ctx, "op-0000001", saleInput({ date: "2026-01-10", product: "Riz", customerName: "Ngo" }));
    await record(
      ctx,
      "op-0000002",
      saleInput({ date: "2026-02-10", product: "Huile", unitPrice: 1000, quantity: 1, paymentMethod: "CASH" }),
    );
    await record(ctx, "op-0000003", purchaseInput({ date: "2026-02-12", amount: 20000 }));
    await record(ctx, "op-0000004", expenseInput({ date: "2026-03-01", amount: 5000 }));
    return ctx;
  }
  const query = (ctx: Ctx, extra: object = {}) => ({
    ownerId: OWNER,
    businessId: ctx.businessId,
    fiscalYearId: ctx.fiscalYearId,
    ...extra,
  });

  it("lists, filters, searches and paginates", async () => {
    const ctx = await filled();
    expect((await ctx.list.execute(query(ctx))).items.map((op) => op.id)).toEqual([
      "op-0000004",
      "op-0000003",
      "op-0000002",
      "op-0000001",
    ]);
    expect((await ctx.list.execute(query(ctx, { filter: { type: "SALE" } }))).total).toBe(2);
    expect((await ctx.list.execute(query(ctx, { filter: { query: "huile" } }))).items.map((op) => op.id)).toEqual([
      "op-0000002",
    ]);

    const page = await ctx.list.execute(query(ctx, { page: { limit: 3 } }));
    expect(page).toMatchObject({ total: 4, nextOffset: 3 });
  });

  it("only lists the operations of the requested fiscal year, business and account", async () => {
    const ctx = await filled();
    await expectDomainErrorAsync(
      () => ctx.list.execute({ ownerId: OTHER, businessId: ctx.businessId, fiscalYearId: ctx.fiscalYearId }),
      "BUSINESS_NOT_FOUND",
    );
    await expectDomainErrorAsync(() => ctx.list.execute(query(ctx, { fiscalYearId: "nope" })), "FISCAL_YEAR_NOT_FOUND");
    const other = await ctx.fiscalYears.list(OTHER, ctx.otherBusinessId);
    expect(
      (await ctx.list.execute({ ownerId: OTHER, businessId: ctx.otherBusinessId, fiscalYearId: other[0].id })).total,
    ).toBe(0);
  });

  it("computes the dashboard from the stored operations, ignoring cancelled ones", async () => {
    const ctx = await filled();
    await ctx.cancel.execute({ ownerId: OWNER, businessId: ctx.businessId, operationId: "op-0000004" });

    const board = await ctx.dashboard.execute({
      ownerId: OWNER,
      businessId: ctx.businessId,
      fiscalYearId: ctx.fiscalYearId,
    });
    expect(board.totals).toEqual({ revenue: 31000, purchases: 20000, expenses: 0, estimatedResult: 11000 });
    expect(board.counts.cancelled).toBe(1);
    expect(board.monthly).toHaveLength(12);
  });

  it("gets one operation and hides another account's", async () => {
    const ctx = await filled();
    expect(
      await ctx.get.execute({ ownerId: OWNER, businessId: ctx.businessId, operationId: "op-0000001" }),
    ).toMatchObject({ product: "Riz" });
    await expectDomainErrorAsync(
      () => ctx.get.execute({ ownerId: OWNER, businessId: ctx.businessId, operationId: "nope" }),
      "OPERATION_NOT_FOUND",
    );
    await expectDomainErrorAsync(
      () => ctx.get.execute({ ownerId: OTHER, businessId: ctx.businessId, operationId: "op-0000001" }),
      "BUSINESS_NOT_FOUND",
    );
  });
});

describe("categories (UC9)", () => {
  it("lists the system categories and the business's own, sorted", async () => {
    const ctx = await setup();
    await ctx.createCategory.execute({
      ownerId: OWNER,
      businessId: ctx.businessId,
      label: "Zinc",
      type: "PURCHASE",
      accountCode: "601",
    });
    await ctx.createCategory.execute({
      ownerId: OWNER,
      businessId: ctx.businessId,
      label: "Clous",
      type: "PURCHASE",
      accountCode: "601",
    });

    const result = await ctx.listCategories.execute({ ownerId: OWNER, businessId: ctx.businessId });
    expect(result.system.length).toBeGreaterThan(10);
    expect(result.custom.map((c) => c.label)).toEqual(["Clous", "Zinc"]);
  });

  it("keeps custom categories private to their business", async () => {
    const ctx = await setup();
    await ctx.createCategory.execute({
      ownerId: OWNER,
      businessId: ctx.businessId,
      label: "Clous",
      type: "PURCHASE",
      accountCode: "601",
    });
    const other = await ctx.listCategories.execute({ ownerId: OTHER, businessId: ctx.otherBusinessId });
    expect(other.custom).toEqual([]);
    await expectDomainErrorAsync(
      () => ctx.listCategories.execute({ ownerId: OTHER, businessId: ctx.businessId }),
      "BUSINESS_NOT_FOUND",
    );
  });

  it("refuses duplicate names and invalid accounts", async () => {
    const ctx = await setup();
    const base = { ownerId: OWNER, businessId: ctx.businessId, type: "PURCHASE" as const, accountCode: "601" };
    await ctx.createCategory.execute({ ...base, label: "Clous" });
    await expectDomainErrorAsync(
      () => ctx.createCategory.execute({ ...base, label: " CLOUS " }),
      "CATEGORY_ALREADY_EXISTS",
    );
    await expectDomainErrorAsync(
      () => ctx.createCategory.execute({ ...base, label: "X", accountCode: "701" }),
      "INVALID_ACCOUNT_CODE",
    );
  });

  it("renames and archives, and refuses unknown categories", async () => {
    const ctx = await setup();
    const base = { ownerId: OWNER, businessId: ctx.businessId };
    const created = await ctx.createCategory.execute({ ...base, label: "Clous", type: "PURCHASE", accountCode: "601" });

    expect((await ctx.renameCategory.execute({ ...base, categoryCode: created.code, label: "Vis" })).label).toBe("Vis");
    const archived = await ctx.archiveCategory.execute({ ...base, categoryCode: created.code });
    expect(archived.archived).toBe(true);
    expect(await ctx.archiveCategory.execute({ ...base, categoryCode: created.code })).toEqual(archived);

    await expectDomainErrorAsync(
      () => ctx.renameCategory.execute({ ...base, categoryCode: "custom-none", label: "X" }),
      "CATEGORY_NOT_FOUND",
    );
    await expectDomainErrorAsync(
      () => ctx.archiveCategory.execute({ ownerId: OTHER, businessId: ctx.businessId, categoryCode: created.code }),
      "BUSINESS_NOT_FOUND",
    );
  });
});

describe("RequestReceiptUpload (UC6, first step)", () => {
  const ref = (ctx: Ctx) => ({ ownerId: OWNER, businessId: ctx.businessId, operationId: "op-0000001" });

  it("returns a one-time upload URL inside the owner's own receipt folder", async () => {
    const ctx = await setup();
    const result = await ctx.requestUpload.execute({ ownerId: OWNER, contentType: "image/png" });
    expect(result.storagePath).toMatch(new RegExp(`^users/${OWNER}/receipts/[^/]+\\.png$`));
    expect(result.uploadUrl).toContain(result.storagePath);
    expect(result.token).toBe("upload-token");
  });

  it("gives a path that AddReceipt accepts, and a different path each time", async () => {
    const ctx = await setup();
    await record(ctx, "op-0000001", purchaseInput());
    let counter = 0; // real ids are UUIDs; the sequential test ids are too short for a file name
    const upload = new RequestReceiptUpload({
      storage: ctx.storage,
      ids: { next: () => `receipt-${(counter += 1)}-abcdef` },
    });
    const first = await upload.execute({ ownerId: OWNER, contentType: "image/jpeg" });
    const second = await upload.execute({ ownerId: OWNER, contentType: "image/jpeg" });
    expect(second.storagePath).not.toBe(first.storagePath);
    ctx.storage.files.set(first.storagePath, { contentType: "image/jpeg", sizeBytes: 1000 });
    await expect(ctx.addReceipt.execute({ ...ref(ctx), storagePath: first.storagePath })).resolves.toBeDefined();
  });

  it("refuses anything but a JPEG, PNG or WebP photo", async () => {
    const ctx = await setup();
    await expectDomainErrorAsync(
      () => ctx.requestUpload.execute({ ownerId: OWNER, contentType: "application/pdf" }),
      "INVALID_RECEIPT_TYPE",
    );
  });
});
