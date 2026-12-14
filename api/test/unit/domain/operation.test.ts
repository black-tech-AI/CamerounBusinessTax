import { createCustomer, customerNameKey, withPhone } from "../../../src/domain/operations/customer";
import {
  addReceipt,
  cancelOperation,
  createOperation,
  MAX_RECEIPTS_PER_OPERATION,
  OperationContext,
  OperationInput,
  removeReceipt,
  updateOperation,
} from "../../../src/domain/operations/operation";
import { queryOperations } from "../../../src/domain/operations/operation-query";
import { assertPaymentMethod } from "../../../src/domain/operations/payment-method";
import { buildReceipt } from "../../../src/domain/operations/receipt";
import {
  aFiscalYear,
  aReceipt,
  BUSINESS_ID,
  expenseInput,
  makeOperation,
  NOW,
  operationContext,
  OWNER_ID,
  purchaseInput,
  saleInput,
} from "../../support/factories";
import { expectDomainError } from "../../support/assertions";
import {
  assignableCategories,
  createCustomCategory,
  archiveCustomCategory,
} from "../../../src/domain/operations/category";

const create = (input: OperationInput = saleInput(), overrides: Partial<OperationContext> = {}) =>
  createOperation({ ...operationContext(overrides), id: "op-1", businessId: BUSINESS_ID, input });

describe("payment method", () => {
  it("accepts the three methods of the design book only", () => {
    for (const method of ["MTN_MOMO", "ORANGE_MONEY", "CASH"]) expect(assertPaymentMethod(method)).toBe(method);
    expectDomainError(() => assertPaymentMethod("VISA"), "INVALID_PAYMENT_METHOD");
  });
});

describe("creating operations", () => {
  it("computes the total of a sale from quantity and unit price", () => {
    const sale = create(saleInput({ quantity: 3, unitPrice: 2500 }));
    expect(sale).toMatchObject({
      type: "SALE",
      amount: 7500,
      status: "ACTIVE",
      version: 1,
      categoryCode: "701",
      customerId: null,
      amountReceived: null,
      fiscalYearId: "fy-2026",
    });
  });

  it("keeps the customer given by the application layer on a sale only", () => {
    const sale = create(saleInput({ customerName: " Jean " }), { customerId: "cust-1" });
    expect(sale).toMatchObject({ customerId: "cust-1", customerName: "Jean" });
    expect(create(purchaseInput(), { customerId: "cust-1" })).not.toHaveProperty("customerId");
  });

  it("creates purchases and expenses with their own fields", () => {
    expect(create(purchaseInput({ description: " sacs " }))).toMatchObject({
      type: "PURCHASE",
      supplier: "Grossiste du marché",
      description: "sacs",
      amount: 12000,
    });
    expect(create(expenseInput())).toMatchObject({ type: "EXPENSE", label: "Facture d'électricité", amount: 8000 });
  });

  it("allows a purchase or expense without category, to be completed later", () => {
    expect(create(purchaseInput({ categoryCode: undefined })).categoryCode).toBeNull();
    expect(create(expenseInput({ categoryCode: null })).categoryCode).toBeNull();
  });

  it("rejects invalid amounts, quantities and texts", () => {
    expectDomainError(() => create(saleInput({ quantity: 0 })), "INVALID_QUANTITY");
    expectDomainError(() => create(saleInput({ unitPrice: -1 })), "INVALID_AMOUNT");
    expectDomainError(() => create(saleInput({ product: " " })), "REQUIRED_FIELD");
    expectDomainError(() => create(purchaseInput({ amount: 0 })), "INVALID_AMOUNT");
    expectDomainError(() => create(purchaseInput({ supplier: "" })), "REQUIRED_FIELD");
    expectDomainError(() => create(expenseInput({ label: "" })), "REQUIRED_FIELD");
  });

  it("rejects a total beyond the maximum amount", () => {
    expectDomainError(() => create(saleInput({ quantity: 1_000_000, unitPrice: 2_000_000 })), "INVALID_AMOUNT");
  });

  it("validates the amount received on a sale", () => {
    expect(create(saleInput({ amountReceived: 0 }))).toMatchObject({ amountReceived: 0 });
    expect(create(saleInput({ amountReceived: 30000 }))).toMatchObject({ amountReceived: 30000 });
    expectDomainError(() => create(saleInput({ amountReceived: 30001 })), "AMOUNT_RECEIVED_TOO_HIGH");
    expectDomainError(() => create(saleInput({ amountReceived: -1 })), "INVALID_AMOUNT");
  });

  it("rejects dates that are invalid or outside the fiscal year", () => {
    expectDomainError(() => create(saleInput({ date: "2027-01-01" })), "DATE_OUTSIDE_FISCAL_YEAR");
    expectDomainError(() => create(saleInput({ date: "2025-12-31" })), "DATE_OUTSIDE_FISCAL_YEAR");
    expectDomainError(() => create(saleInput({ date: "10/03/2026" })), "INVALID_DATE");
    expect(create(saleInput({ date: "2026-12-31" })).date).toBe("2026-12-31");
  });

  it("rejects an unknown payment method", () => {
    expectDomainError(() => create(saleInput({ paymentMethod: "BITCOIN" })), "INVALID_PAYMENT_METHOD");
  });

  it("rejects categories that do not exist or do not fit the type", () => {
    expectDomainError(() => create(expenseInput({ categoryCode: "zzz" })), "INVALID_CATEGORY");
    expectDomainError(() => create(expenseInput({ categoryCode: "701" })), "CATEGORY_TYPE_MISMATCH");
    expectDomainError(() => create(saleInput({ categoryCode: "605" })), "CATEGORY_TYPE_MISMATCH");
  });

  it("refuses a new operation in a closed fiscal year", () => {
    expectDomainError(
      () => create(saleInput(), { fiscalYear: aFiscalYear({ status: "CLOSED" }) }),
      "FISCAL_YEAR_CLOSED",
    );
  });

  it("remembers the client mutation identifier", () => {
    expect(create(saleInput(), { mutationId: "mut-1" }).lastMutationId).toBe("mut-1");
  });
});

describe("updating operations", () => {
  it("replaces editable fields and raises the version", () => {
    const sale = makeOperation(saleInput());
    const updated = updateOperation(
      sale,
      operationContext({ now: NOW + 10, mutationId: "m2" }),
      saleInput({ quantity: 4, product: "Riz 50 kg" }),
    );
    expect(updated).toMatchObject({
      id: sale.id,
      amount: 60000,
      product: "Riz 50 kg",
      version: 2,
      lastMutationId: "m2",
      createdAt: sale.createdAt,
      modifiedAt: NOW + 10,
    });
  });

  it("keeps receipts through an update", () => {
    const withReceipt = addReceipt(makeOperation(purchaseInput()), aReceipt(), { fiscalYear: aFiscalYear(), now: NOW });
    const updated = updateOperation(withReceipt, operationContext(), purchaseInput({ amount: 5000 }));
    expect(updated.receipts).toHaveLength(1);
  });

  it("refuses to change the type, or to edit a cancelled operation", () => {
    const sale = makeOperation(saleInput());
    expectDomainError(() => updateOperation(sale, operationContext(), expenseInput()), "OPERATION_TYPE_CANNOT_CHANGE");

    const cancelled = cancelOperation(sale, { fiscalYear: aFiscalYear(), now: NOW, mutationId: null });
    expectDomainError(() => updateOperation(cancelled, operationContext(), saleInput()), "OPERATION_CANCELLED");
  });

  it("refuses an update made against another fiscal year", () => {
    const sale = makeOperation(saleInput());
    const other = aFiscalYear({ id: "fy-other" });
    expectDomainError(
      () => updateOperation(sale, operationContext({ fiscalYear: other }), saleInput()),
      "FISCAL_YEAR_MISMATCH",
    );
  });

  it("lets an operation keep a category that was archived since", () => {
    const custom = createCustomCategory({
      id: "c1",
      businessId: BUSINESS_ID,
      label: "Sacs",
      type: "PURCHASE",
      accountCode: "608",
      existing: assignableCategories([]),
      now: NOW,
    });
    const withCustom = makeOperation(purchaseInput({ categoryCode: "608" }), { categoryCode: custom.code } as never);
    const categories = assignableCategories([archiveCustomCategory(custom, NOW)]);

    const kept = updateOperation(
      withCustom,
      operationContext({ categories }),
      purchaseInput({ categoryCode: custom.code, amount: 100 }),
    );
    expect(kept.categoryCode).toBe(custom.code);
    expectDomainError(
      () =>
        updateOperation(withCustom, operationContext({ categories }), purchaseInput({ categoryCode: "custom-other" })),
      "INVALID_CATEGORY",
    );
  });
});

describe("cancelling operations", () => {
  const ctx = { fiscalYear: aFiscalYear(), now: NOW + 5, mutationId: "m3" };

  it("marks the operation cancelled and keeps it on record", () => {
    const cancelled = cancelOperation(makeOperation(), { ...ctx, reason: " erreur de saisie " });
    expect(cancelled).toMatchObject({
      status: "CANCELLED",
      cancelledAt: NOW + 5,
      cancelReason: "erreur de saisie",
      version: 2,
      lastMutationId: "m3",
    });
  });

  it("is idempotent", () => {
    const cancelled = cancelOperation(makeOperation(), ctx);
    expect(cancelOperation(cancelled, { ...ctx, now: NOW + 99 })).toBe(cancelled);
  });

  it("is refused in a closed fiscal year", () => {
    expectDomainError(
      () => cancelOperation(makeOperation(), { ...ctx, fiscalYear: aFiscalYear({ status: "CLOSED" }) }),
      "FISCAL_YEAR_CLOSED",
    );
  });
});

describe("receipts", () => {
  const ctx = { fiscalYear: aFiscalYear(), now: NOW + 1 };
  const path = (name: string) => `users/${OWNER_ID}/receipts/${name}`;
  const build = (overrides: Partial<Parameters<typeof buildReceipt>[0]> = {}) =>
    buildReceipt({
      ownerId: OWNER_ID,
      storagePath: path("abcdefgh.jpg"),
      contentType: "image/jpeg",
      sizeBytes: 2048,
      now: NOW,
      ...overrides,
    });

  it("builds a receipt from a file in the owner's folder", () => {
    expect(build()).toMatchObject({ id: "abcdefgh", storagePath: path("abcdefgh.jpg"), sizeBytes: 2048 });
  });

  it("refuses files outside the owner's folder or with unsafe names", () => {
    expectDomainError(() => build({ storagePath: "users/other/receipts/abcdefgh.jpg" }), "INVALID_RECEIPT_PATH");
    expectDomainError(() => build({ storagePath: path("../secret.jpg") }), "INVALID_RECEIPT_PATH");
    expectDomainError(() => build({ storagePath: path("short.jpg") }), "INVALID_RECEIPT_PATH");
    expectDomainError(() => build({ storagePath: path("abcdefgh.exe") }), "INVALID_RECEIPT_PATH");
    expectDomainError(() => build({ storagePath: path("sub/abcdefgh.jpg") }), "INVALID_RECEIPT_PATH");
  });

  it("refuses wrong content types and oversized or empty files", () => {
    expectDomainError(() => build({ contentType: "application/pdf" }), "INVALID_RECEIPT_TYPE");
    expectDomainError(() => build({ sizeBytes: 5 * 1024 * 1024 + 1 }), "RECEIPT_TOO_LARGE");
    expectDomainError(() => build({ sizeBytes: 0 }), "RECEIPT_TOO_LARGE");
  });

  it("attaches a receipt once and ignores a repeat", () => {
    const operation = makeOperation(purchaseInput());
    const once = addReceipt(operation, aReceipt("receipt01"), ctx);
    expect(once.receipts).toHaveLength(1);
    expect(once.version).toBe(operation.version + 1);
    expect(addReceipt(once, aReceipt("receipt01"), ctx)).toBe(once);
  });

  it("limits the number of receipts per operation", () => {
    let operation = makeOperation(purchaseInput());
    for (let i = 0; i < MAX_RECEIPTS_PER_OPERATION; i += 1) {
      operation = addReceipt(operation, aReceipt(`receipt${i}x`), ctx);
    }
    expectDomainError(() => addReceipt(operation, aReceipt("receiptover"), ctx), "TOO_MANY_RECEIPTS");
  });

  it("removes a receipt and returns it so its file can be deleted", () => {
    const operation = addReceipt(makeOperation(purchaseInput()), aReceipt("receipt01"), ctx);
    const { operation: after, removed } = removeReceipt(operation, "receipt01", ctx);
    expect(after.receipts).toHaveLength(0);
    expect(removed.id).toBe("receipt01");
    expectDomainError(() => removeReceipt(after, "receipt01", ctx), "RECEIPT_NOT_FOUND");
  });

  it("refuses receipt changes on cancelled operations and closed years", () => {
    const cancelled = cancelOperation(makeOperation(purchaseInput()), { ...ctx, mutationId: null });
    expectDomainError(() => addReceipt(cancelled, aReceipt(), ctx), "OPERATION_CANCELLED");
    expectDomainError(
      () =>
        addReceipt(makeOperation(purchaseInput()), aReceipt(), {
          ...ctx,
          fiscalYear: aFiscalYear({ status: "CLOSED" }),
        }),
      "FISCAL_YEAR_CLOSED",
    );
  });
});

describe("customers", () => {
  it("creates a customer with an optional valid phone", () => {
    const customer = createCustomer({
      id: "c1",
      businessId: BUSINESS_ID,
      name: " Mme Ngo ",
      phone: "+237 650 12 34 56",
      now: NOW,
    });
    expect(customer).toMatchObject({ name: "Mme Ngo", phone: "+237 650 12 34 56" });
    expect(createCustomer({ id: "c2", businessId: BUSINESS_ID, name: "X", now: NOW }).phone).toBeNull();
    expectDomainError(
      () => createCustomer({ id: "c3", businessId: BUSINESS_ID, name: "X", phone: "abc", now: NOW }),
      "INVALID_PHONE",
    );
    expectDomainError(
      () => createCustomer({ id: "c4", businessId: BUSINESS_ID, name: " ", now: NOW }),
      "REQUIRED_FIELD",
    );
  });

  it("matches names regardless of case and accents", () => {
    expect(customerNameKey("Éléonore  Mbarga")).toBe(customerNameKey("eleonore mbarga"));
  });

  it("fills a missing phone but never erases an existing one", () => {
    const customer = createCustomer({ id: "c1", businessId: BUSINESS_ID, name: "Ngo", now: NOW });
    const withNumber = withPhone(customer, "650123456", NOW + 1);
    expect(withNumber.phone).toBe("650123456");
    expect(withPhone(withNumber, null, NOW + 2)).toBe(withNumber);
    expect(withPhone(withNumber, "650123456", NOW + 2)).toBe(withNumber);
  });
});

describe("searching operations", () => {
  const operations = [
    makeOperation(saleInput({ date: "2026-01-10", product: "Riz parfumé", customerName: "Éléonore" }), {}, "s1"),
    makeOperation(
      saleInput({ date: "2026-02-10", product: "Huile", unitPrice: 1000, quantity: 1, paymentMethod: "CASH" }),
      {},
      "s2",
    ),
    makeOperation(purchaseInput({ date: "2026-02-10", supplier: "Grossiste Mbeng", amount: 50000 }), {}, "p1"),
    makeOperation(expenseInput({ date: "2026-03-01", label: "Loyer" }), {}, "e1"),
    cancelOperation(makeOperation(expenseInput({ date: "2026-03-02", label: "Doublon" }), {}, "e2"), {
      fiscalYear: aFiscalYear(),
      now: NOW,
      mutationId: null,
    }),
  ];
  const ids = (filter = {}, page = {}) =>
    queryOperations(operations, filter, page).items.map((operation) => operation.id);

  it("lists the most recent first", () => {
    expect(ids()).toEqual(["e2", "e1", "p1", "s2", "s1"]);
  });

  it("filters by type, status, category, payment method and dates", () => {
    expect(ids({ type: "SALE" })).toEqual(["s2", "s1"]);
    expect(ids({ status: "CANCELLED" })).toEqual(["e2"]);
    expect(ids({ categoryCode: "605" })).toEqual(["e2", "e1"]);
    expect(ids({ paymentMethod: "CASH" })).toEqual(["p1", "s2"]);
    expect(ids({ dateFrom: "2026-02-01", dateTo: "2026-02-28" })).toEqual(["p1", "s2"]);
  });

  it("filters by amount range and receipt presence", () => {
    expect(ids({ minAmount: 30000 })).toEqual(["p1", "s1"]);
    expect(ids({ minAmount: 30001 })).toEqual(["p1"]);
    expect(ids({ maxAmount: 1000 })).toEqual(["s2"]);
    expect(ids({ hasReceipt: true })).toEqual([]);
    expect(ids({ hasReceipt: false })).toHaveLength(5);
  });

  it("searches product, customer, supplier and label ignoring accents and case", () => {
    expect(ids({ query: "RIZ" })).toEqual(["s1"]);
    expect(ids({ query: "eleonore" })).toEqual(["s1"]);
    expect(ids({ query: "mbeng" })).toEqual(["p1"]);
    expect(ids({ query: "loyer" })).toEqual(["e1"]);
    expect(ids({ query: "introuvable" })).toEqual([]);
  });

  it("paginates with a next offset", () => {
    const first = queryOperations(operations, {}, { limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first).toMatchObject({ total: 5, nextOffset: 2 });
    const last = queryOperations(operations, {}, { limit: 2, offset: 4 });
    expect(last).toMatchObject({ nextOffset: null });
    expect(last.items).toHaveLength(1);
  });

  it("rejects invalid page requests", () => {
    expectDomainError(() => queryOperations(operations, {}, { limit: 0 }), "INVALID_PAGE");
    expectDomainError(() => queryOperations(operations, {}, { limit: 1000 }), "INVALID_PAGE");
    expectDomainError(() => queryOperations(operations, {}, { offset: -1 }), "INVALID_PAGE");
  });
});
