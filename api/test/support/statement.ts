import { DsfStatement } from "../../src/domain/dsf/dsf-statement";

/** A statement built by hand for the document generators (tests only). */
export function aStatement(overrides: Partial<DsfStatement> = {}): DsfStatement {
  return {
    mention: "Document préparatoire, non transmis à l'administration",
    generatedAt: Date.UTC(2027, 0, 2, 9, 0, 0),
    identification: {
      businessName: "Boutique Ngo & Fils",
      taxpayerNumber: "M012345678901A",
      activityType: "Commerce de détail",
      regime: "Régime simplifié",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    },
    incomeStatement: {
      revenue: [{ accountCode: "701", label: "Ventes de marchandises", amount: 1_250_000 }],
      totalRevenue: 1_250_000,
      purchases: [{ accountCode: "601", label: "Achats de marchandises", amount: 700_000 }],
      totalPurchases: 700_000,
      expenses: [{ accountCode: "622", label: "Transport", amount: 50_000 }],
      totalExpenses: 50_000,
      result: 500_000,
      resultType: "PROFIT",
    },
    treasury: {
      inflow: 1_250_000,
      outflow: 750_000,
      net: 500_000,
      byPaymentMethod: [
        { paymentMethod: "MTN_MOMO", inflow: 1_000_000, outflow: 400_000, net: 600_000 },
        { paymentMethod: "CASH", inflow: 250_000, outflow: 350_000, net: -100_000 },
      ],
    },
    monthly: [
      { month: "2026-01", revenue: 600_000, purchases: 300_000, expenses: 20_000, result: 280_000 },
      { month: "2026-02", revenue: 650_000, purchases: 400_000, expenses: 30_000, result: 220_000 },
    ],
    supportingDocuments: { operations: 10, withReceipt: 7, withoutReceipt: 3 },
    openWarnings: [{ code: "MISSING_RECEIPT", message: "L'achat « Grossiste » n'a pas de justificatif" }],
    ...overrides,
  };
}
