import {
  AdminGetBusiness,
  AdminGetOperationDetail,
  maskPhone,
} from "../../../src/application/use-cases/admin/directory";
import { RecordingDirectory } from "../../support/admin";
import {
  aBusiness,
  aFiscalYear,
  expenseInput,
  makeOperation,
  saleInput,
  aReceipt,
  OWNER_ID,
  BUSINESS_ID,
} from "../../support/factories";
import { FakeClock, InMemoryCategories, InMemoryFiscalYears, InMemoryOperations } from "../../support/in-memory";

describe("maskPhone", () => {
  it("keeps the country code and the last three digits", () => {
    expect(maskPhone("+237677777777")).toBe("+237 *** 777");
  });
  it("hides short or odd values entirely", () => {
    expect(maskPhone("12345")).toBe("***");
    expect(maskPhone("")).toBe("***");
  });
});

function setup() {
  const directory = new RecordingDirectory();
  const business = {
    ownerId: OWNER_ID,
    id: BUSINESS_ID,
    name: aBusiness().name,
    activityType: "Commerce",
    taxpayerNumber: null,
    regime: null,
    ownerPhone: "+237650000001",
    createdAt: 1,
    fiscalYearCount: 2,
    operationCount: 2,
  };
  directory.findBusiness = async () => business;
  const fiscalYears = new InMemoryFiscalYears();
  const operations = new InMemoryOperations();
  const categories = new InMemoryCategories();
  const deps = { directory, clock: new FakeClock(), fiscalYears, operations, categories };
  return { directory, fiscalYears, operations, deps };
}

describe("AdminGetBusiness", () => {
  it("computes the totals of the current year with the entrepreneur's dashboard rules", async () => {
    const { fiscalYears, operations, deps } = setup();
    await fiscalYears.save(
      OWNER_ID,
      aFiscalYear({ id: "fy-2025", startDate: "2025-01-01", endDate: "2025-12-31", status: "CLOSED" }),
    );
    await fiscalYears.save(OWNER_ID, aFiscalYear({ id: "fy-2026", status: "IN_PREPARATION" }));
    await operations.save(OWNER_ID, makeOperation(saleInput(), {}, "sale-0001"));
    await operations.save(OWNER_ID, makeOperation(expenseInput(), {}, "exp-0001"));
    await operations.save(OWNER_ID, makeOperation(saleInput(), { status: "CANCELLED" }, "sale-0002"));
    const result = await new AdminGetBusiness(deps).execute({ ownerId: OWNER_ID, businessId: BUSINESS_ID });
    expect(result.currentYearTotals).toMatchObject({
      fiscalYearId: "fy-2026",
      revenue: 30000,
      expenses: 8000,
      estimatedResult: 22000,
    });
  });

  it("picks the latest closed year when none is open, and returns null totals without any year", async () => {
    const { fiscalYears, deps } = setup();
    const empty = await new AdminGetBusiness(deps).execute({ ownerId: OWNER_ID, businessId: BUSINESS_ID });
    expect(empty.currentYearTotals).toBeNull();
    await fiscalYears.save(
      OWNER_ID,
      aFiscalYear({ id: "fy-2025", startDate: "2025-01-01", endDate: "2025-12-31", status: "CLOSED" }),
    );
    const closed = await new AdminGetBusiness(deps).execute({ ownerId: OWNER_ID, businessId: BUSINESS_ID });
    expect(closed.currentYearTotals?.fiscalYearId).toBe("fy-2025");
  });

  it("answers not found for an unknown business", async () => {
    const { directory, deps } = setup();
    directory.findBusiness = async () => null;
    await expect(
      new AdminGetBusiness(deps).execute({ ownerId: OWNER_ID, businessId: "zzzzzzzz" }),
    ).rejects.toMatchObject({
      code: "BUSINESS_NOT_FOUND",
    });
  });
});

describe("AdminGetOperationDetail", () => {
  it("leaves out customer identity, storage paths and the mutation id", async () => {
    const { operations, deps } = setup();
    await operations.save(
      OWNER_ID,
      makeOperation(
        saleInput({ customerName: "Client Secret" }),
        { receipts: [aReceipt("rcpt0001")], customerName: "Client Secret" },
        "sale-0001",
      ),
    );
    const result = await new AdminGetOperationDetail(deps).execute({
      ownerId: OWNER_ID,
      businessId: BUSINESS_ID,
      operationId: "sale-0001",
    });
    const text = JSON.stringify(result);
    expect(text).not.toContain("Client Secret");
    expect(text).not.toContain("storagePath");
    expect(text).not.toContain("users/");
    expect(text).not.toContain("lastMutationId");
    expect(result.operation).toMatchObject({ type: "SALE", amount: 30000, categoryLabel: expect.any(String) });
    expect(result.operation.receipts).toEqual([
      { id: "rcpt0001", contentType: "image/jpeg", sizeBytes: 1000, addedAt: expect.any(Number) },
    ]);
  });

  it("answers not found for an unknown operation", async () => {
    const { deps } = setup();
    await expect(
      new AdminGetOperationDetail(deps).execute({
        ownerId: OWNER_ID,
        businessId: BUSINESS_ID,
        operationId: "nothing-00",
      }),
    ).rejects.toMatchObject({ code: "OPERATION_NOT_FOUND" });
  });
});
