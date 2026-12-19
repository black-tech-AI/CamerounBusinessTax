import { alertId, countOpenBlocking, openAlerts } from "../../../src/domain/checks/alert";
import { reconcileAlerts, runConsistencyChecks } from "../../../src/domain/checks/consistency-checks";
import { buildDsfStatement, DSF_DISCLAIMER } from "../../../src/domain/dsf/dsf-statement";
import { cancelOperation, Operation } from "../../../src/domain/operations/operation";
import { assignableCategories, createCustomCategory } from "../../../src/domain/operations/category";
import { computeDashboard, UNCATEGORIZED_LABEL } from "../../../src/domain/reporting/dashboard";
import { expectDomainError } from "../../support/assertions";
import {
  aBusiness,
  aFiscalYear,
  anAlert,
  aReceipt,
  BUSINESS_ID,
  expenseInput,
  makeOperation,
  NOW,
  purchaseInput,
  saleInput,
} from "../../support/factories";
import { addReceipt } from "../../../src/domain/operations/operation";

const categories = assignableCategories([]);
const fiscalYear = aFiscalYear();
const withReceipt = (operation: Operation) =>
  addReceipt(operation, aReceipt(`receipt-${operation.id}`), { fiscalYear, now: NOW });
const cancelled = (operation: Operation) => cancelOperation(operation, { fiscalYear, now: NOW, mutationId: null });

/** A small, fully known year: revenue 80 000, purchases 20 000, expenses 15 000. */
function sampleYear(): Operation[] {
  return [
    makeOperation(
      saleInput({ date: "2026-01-15", quantity: 2, unitPrice: 15000, paymentMethod: "MTN_MOMO" }),
      {},
      "s1",
    ), // 30 000
    makeOperation(
      saleInput({ date: "2026-02-10", quantity: 1, unitPrice: 50000, paymentMethod: "CASH", amountReceived: 40000 }),
      {},
      "s2",
    ), // 50 000, 40 000 collected
    withReceipt(makeOperation(purchaseInput({ date: "2026-01-20", amount: 20000, paymentMethod: "CASH" }), {}, "p1")),
    withReceipt(
      makeOperation(
        expenseInput({ date: "2026-02-20", amount: 10000, categoryCode: "605", paymentMethod: "ORANGE_MONEY" }),
        {},
        "e1",
      ),
    ),
    makeOperation(
      expenseInput({ date: "2026-02-25", amount: 5000, categoryCode: "605", paymentMethod: "ORANGE_MONEY" }),
      {},
      "e2",
    ),
  ];
}

describe("dashboard", () => {
  const dashboard = computeDashboard({ fiscalYear, operations: sampleYear(), categories });

  it("totals revenue, purchases, expenses and the estimated result", () => {
    expect(dashboard.totals).toEqual({ revenue: 80000, purchases: 20000, expenses: 15000, estimatedResult: 45000 });
  });

  it("reports treasury from what was actually collected and paid", () => {
    expect(dashboard.treasury.inflow).toBe(70000); // 30 000 + 40 000 received
    expect(dashboard.treasury.outflow).toBe(35000);
    expect(dashboard.treasury.net).toBe(35000);
    const byMethod = Object.fromEntries(dashboard.treasury.byPaymentMethod.map((row) => [row.paymentMethod, row]));
    expect(byMethod.MTN_MOMO).toMatchObject({ inflow: 30000, outflow: 0, net: 30000 });
    expect(byMethod.CASH).toMatchObject({ inflow: 40000, outflow: 20000, net: 20000 });
    expect(byMethod.ORANGE_MONEY).toMatchObject({ inflow: 0, outflow: 15000, net: -15000 });
  });

  it("gives one row per month of the fiscal year, including empty months", () => {
    expect(dashboard.monthly).toHaveLength(12);
    expect(dashboard.monthly[0]).toEqual({
      month: "2026-01",
      revenue: 30000,
      purchases: 20000,
      expenses: 0,
      result: 10000,
    });
    expect(dashboard.monthly[1]).toEqual({
      month: "2026-02",
      revenue: 50000,
      purchases: 0,
      expenses: 15000,
      result: 35000,
    });
    expect(dashboard.monthly[5]).toEqual({ month: "2026-06", revenue: 0, purchases: 0, expenses: 0, result: 0 });
    expect(dashboard.monthly.reduce((sum, row) => sum + row.result, 0)).toBe(dashboard.totals.estimatedResult);
  });

  it("ranks spending by category, largest first", () => {
    expect(dashboard.spendingByCategory).toEqual([
      { categoryCode: "601", label: "Achats de marchandises", amount: 20000 },
      { categoryCode: "605", label: "Eau, électricité, carburant et autres achats", amount: 15000 },
    ]);
  });

  it("counts operations, uncategorized items and missing receipts", () => {
    expect(dashboard.counts).toEqual({
      sales: 2,
      purchases: 1,
      expenses: 2,
      cancelled: 0,
      uncategorized: 0,
      withoutReceipt: 1,
    });
  });

  it("leaves cancelled operations out of every figure but counts them", () => {
    const operations = [
      ...sampleYear(),
      cancelled(makeOperation(saleInput({ unitPrice: 999999, quantity: 1 }), {}, "gone")),
    ];
    const result = computeDashboard({ fiscalYear, operations, categories });
    expect(result.totals.revenue).toBe(80000);
    expect(result.counts.cancelled).toBe(1);
  });

  it("shows uncategorized spending under its own label", () => {
    const operations = [makeOperation(expenseInput({ categoryCode: null, amount: 700 }), {}, "x")];
    const result = computeDashboard({ fiscalYear, operations, categories });
    expect(result.spendingByCategory).toEqual([{ categoryCode: null, label: UNCATEGORIZED_LABEL, amount: 700 }]);
    expect(result.counts.uncategorized).toBe(1);
  });

  it("labels operations of an archived custom category", () => {
    const custom = createCustomCategory({
      id: "c1",
      businessId: BUSINESS_ID,
      label: "Sacs",
      type: "PURCHASE",
      accountCode: "608",
      existing: categories,
      now: NOW,
    });
    const operation = makeOperation(
      purchaseInput({ amount: 900 }),
      { categoryCode: custom.code } as Partial<Operation>,
      "x",
    );
    const result = computeDashboard({ fiscalYear, operations: [operation], categories: [...categories, custom] });
    expect(result.spendingByCategory[0].label).toBe("Sacs");
  });

  it("is all zeros for an empty year", () => {
    const empty = computeDashboard({ fiscalYear, operations: [], categories });
    expect(empty.totals).toEqual({ revenue: 0, purchases: 0, expenses: 0, estimatedResult: 0 });
    expect(empty.treasury).toMatchObject({ inflow: 0, outflow: 0, net: 0 });
    expect(empty.spendingByCategory).toEqual([]);
  });
});

describe("consistency checks", () => {
  const business = aBusiness();
  const run = (operations: Operation[], b = business) => runConsistencyChecks({ business: b, operations });

  it("finds nothing when everything is in order", () => {
    const operations = [
      makeOperation(saleInput(), {}, "s1"),
      withReceipt(makeOperation(purchaseInput(), {}, "p1")),
      withReceipt(makeOperation(expenseInput(), {}, "e1")),
    ];
    expect(run(operations)).toEqual([]);
  });

  it("blocks when the taxpayer number is missing", () => {
    const findings = run([], aBusiness({ taxpayerNumber: null }));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ code: "MISSING_TAXPAYER_NUMBER", severity: "BLOCKING", operationId: null });
  });

  it("blocks a purchase or expense without category", () => {
    const findings = run([
      withReceipt(makeOperation(purchaseInput({ categoryCode: null }), {}, "p1")),
      withReceipt(makeOperation(expenseInput({ categoryCode: null }), {}, "e1")),
    ]);
    expect(findings.map((f) => [f.code, f.severity, f.operationId])).toEqual([
      ["MISSING_CATEGORY", "BLOCKING", "e1"],
      ["MISSING_CATEGORY", "BLOCKING", "p1"],
    ]);
  });

  it("only warns about a missing receipt, and never for a sale", () => {
    const findings = run([makeOperation(purchaseInput(), {}, "p1"), makeOperation(saleInput(), {}, "s1")]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ code: "MISSING_RECEIPT", severity: "WARNING", operationId: "p1" });
  });

  it("warns about the payment gap of a sale", () => {
    const findings = run([makeOperation(saleInput({ amountReceived: 20000 }), {}, "s1")]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ code: "PAYMENT_GAP", severity: "WARNING" });
    expect(findings[0].message).toContain("10000 FCFA");
    expect(run([makeOperation(saleInput({ amountReceived: 30000 }), {}, "s2")])).toEqual([]);
  });

  it("ignores cancelled operations", () => {
    expect(run([cancelled(makeOperation(purchaseInput({ categoryCode: null }), {}, "p1"))])).toEqual([]);
  });

  it("lists blocking problems before warnings, with stable keys", () => {
    const findings = run(
      [makeOperation(purchaseInput({ categoryCode: null }), {}, "p1")],
      aBusiness({ taxpayerNumber: null }),
    );
    expect(findings.map((f) => f.severity)).toEqual(["BLOCKING", "BLOCKING", "WARNING"]);
    expect(findings.map((f) => f.key)).toEqual([
      "MISSING_CATEGORY__p1",
      "MISSING_TAXPAYER_NUMBER__business",
      "MISSING_RECEIPT__p1",
    ]);
  });
});

describe("alert reconciliation", () => {
  const finding = {
    key: "MISSING_RECEIPT__op-1",
    code: "MISSING_RECEIPT" as const,
    severity: "WARNING" as const,
    message: "m",
    operationId: "op-1",
  };

  it("creates alerts for new findings", () => {
    const alerts = reconcileAlerts({ fiscalYearId: "fy-2026", existing: [], findings: [finding], now: NOW });
    expect(alerts).toEqual([
      {
        ...finding,
        id: alertId("fy-2026", finding.key),
        fiscalYearId: "fy-2026",
        resolved: false,
        createdAt: NOW,
        resolvedAt: null,
      },
    ]);
  });

  it("keeps the creation date of a problem that is still there", () => {
    const existing = [anAlert({ createdAt: NOW - 1000 })];
    const [alert] = reconcileAlerts({ fiscalYearId: "fy-2026", existing, findings: [finding], now: NOW });
    expect(alert).toMatchObject({ createdAt: NOW - 1000, resolved: false });
  });

  it("marks a problem resolved when it disappears, without deleting it", () => {
    const [alert] = reconcileAlerts({ fiscalYearId: "fy-2026", existing: [anAlert()], findings: [], now: NOW + 5 });
    expect(alert).toMatchObject({ resolved: true, resolvedAt: NOW + 5 });
  });

  it("does not change an alert that was already resolved", () => {
    const resolved = anAlert({ resolved: true, resolvedAt: NOW - 10 });
    const [alert] = reconcileAlerts({ fiscalYearId: "fy-2026", existing: [resolved], findings: [], now: NOW });
    expect(alert).toBe(resolved);
  });

  it("reopens an alert whose problem comes back", () => {
    const resolved = anAlert({ resolved: true, resolvedAt: NOW - 10 });
    const [alert] = reconcileAlerts({ fiscalYearId: "fy-2026", existing: [resolved], findings: [finding], now: NOW });
    expect(alert).toMatchObject({ resolved: false, resolvedAt: null });
  });

  it("counts only open blocking alerts", () => {
    const alerts = [
      anAlert({ severity: "BLOCKING" }),
      anAlert({ id: "b", severity: "BLOCKING", resolved: true }),
      anAlert({ id: "c", severity: "WARNING" }),
    ];
    expect(countOpenBlocking(alerts)).toBe(1);
    expect(openAlerts(alerts)).toHaveLength(2);
  });
});

describe("DSF statement", () => {
  const build = (overrides: Partial<Parameters<typeof buildDsfStatement>[0]> = {}) =>
    buildDsfStatement({
      business: aBusiness(),
      fiscalYear,
      operations: sampleYear(),
      categories,
      alerts: [],
      generatedAt: NOW,
      ...overrides,
    });

  it("carries the mandatory mention and the business identification", () => {
    const dsf = build();
    expect(dsf.mention).toBe(DSF_DISCLAIMER);
    expect(DSF_DISCLAIMER).toBe("Document préparatoire, non transmis à l'administration");
    expect(dsf.identification).toMatchObject({
      businessName: "Boutique Mama Ngozi",
      taxpayerNumber: "M012345678901A",
      regime: "Régime simplifié",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });

  it("groups the income statement by SYSCOHADA account", () => {
    const { incomeStatement } = build();
    expect(incomeStatement.revenue).toEqual([{ accountCode: "701", label: "Ventes de marchandises", amount: 80000 }]);
    expect(incomeStatement.purchases).toEqual([{ accountCode: "601", label: "Achats de marchandises", amount: 20000 }]);
    expect(incomeStatement.expenses).toEqual([
      { accountCode: "605", label: "Eau, électricité, carburant et autres achats", amount: 15000 },
    ]);
    expect(incomeStatement).toMatchObject({
      totalRevenue: 80000,
      totalPurchases: 20000,
      totalExpenses: 15000,
      result: 45000,
      resultType: "PROFIT",
    });
  });

  it("matches the dashboard figures", () => {
    const dsf = build();
    const board = computeDashboard({ fiscalYear, operations: sampleYear(), categories });
    expect(dsf.incomeStatement.result).toBe(board.totals.estimatedResult);
    expect(dsf.treasury).toEqual(board.treasury);
    expect(dsf.monthly).toEqual(board.monthly);
  });

  it("reports a loss and a break-even result", () => {
    const loss = build({ operations: [withReceipt(makeOperation(purchaseInput({ amount: 500 }), {}, "p"))] });
    expect(loss.incomeStatement).toMatchObject({ result: -500, resultType: "LOSS" });
    const zero = build({ operations: [] });
    expect(zero.incomeStatement).toMatchObject({ result: 0, resultType: "BREAK_EVEN" });
  });

  it("aggregates a custom category under its SYSCOHADA account and leaves out cancelled operations", () => {
    const custom = createCustomCategory({
      id: "c1",
      businessId: BUSINESS_ID,
      label: "Sacs",
      type: "PURCHASE",
      accountCode: "608",
      existing: categories,
      now: NOW,
    });
    const operations = [
      makeOperation(purchaseInput({ amount: 900 }), { categoryCode: custom.code } as Partial<Operation>, "p1"),
      cancelled(makeOperation(purchaseInput({ amount: 5000 }), {}, "p2")),
    ];
    const dsf = build({ operations, categories: [...categories, custom] });
    expect(dsf.incomeStatement.purchases).toEqual([{ accountCode: "608", label: "Achats d'emballages", amount: 900 }]);
  });

  it("counts supporting documents for purchases and expenses", () => {
    expect(build().supportingDocuments).toEqual({ operations: 3, withReceipt: 2, withoutReceipt: 1 });
  });

  it("lists the warnings still open, and ignores resolved ones", () => {
    const dsf = build({
      alerts: [anAlert(), anAlert({ id: "x", code: "PAYMENT_GAP", message: "écart", resolved: true })],
    });
    expect(dsf.openWarnings).toEqual([
      { code: "MISSING_RECEIPT", message: "L'achat « Grossiste du marché » n'a pas de justificatif" },
    ]);
  });

  it("refuses to build while a blocking alert is open", () => {
    expectDomainError(
      () => build({ alerts: [anAlert({ severity: "BLOCKING", code: "MISSING_CATEGORY" })] }),
      "BLOCKING_ALERTS_OPEN",
    );
  });

  it("refuses an operation without category even if the alerts were not refreshed", () => {
    const operations = [makeOperation(expenseInput({ categoryCode: null }), {}, "e1")];
    expectDomainError(() => build({ operations }), "UNCATEGORIZED_OPERATIONS");
  });

  it("refuses an operation whose category is unknown", () => {
    const operations = [makeOperation(expenseInput(), { categoryCode: "gone" } as Partial<Operation>, "e1")];
    expectDomainError(() => build({ operations }), "UNKNOWN_CATEGORY");
  });
});
