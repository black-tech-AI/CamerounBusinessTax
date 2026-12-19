import { Alert } from "../../src/domain/checks/alert";
import { Business, createBusiness } from "../../src/domain/business/business";
import { FiscalYear, openFiscalYear } from "../../src/domain/business/fiscal-year";
import { assignableCategories } from "../../src/domain/operations/category";
import {
  createOperation,
  ExpenseInput,
  Operation,
  OperationContext,
  OperationInput,
  PurchaseInput,
  SaleInput,
} from "../../src/domain/operations/operation";
import { buildReceipt, Receipt } from "../../src/domain/operations/receipt";

/** 15 June 2026, 10:00 UTC. */
export const NOW = Date.UTC(2026, 5, 15, 10, 0, 0);

export const OWNER_ID = "user-1";
export const BUSINESS_ID = "biz-1";

export function aBusiness(overrides: Partial<Business> = {}): Business {
  return {
    ...createBusiness({
      id: BUSINESS_ID,
      ownerId: OWNER_ID,
      now: NOW,
      input: {
        name: "Boutique Mama Ngozi",
        activityType: "Commerce de détail",
        taxpayerNumber: "M012345678901A",
        regime: "SIMPLIFIED",
      },
    }),
    ...overrides,
  };
}

export function aFiscalYear(overrides: Partial<FiscalYear> = {}): FiscalYear {
  return {
    ...openFiscalYear({ id: "fy-2026", businessId: BUSINESS_ID, startDate: "2026-01-01", now: NOW }),
    status: "IN_PREPARATION",
    ...overrides,
  };
}

export function operationContext(overrides: Partial<OperationContext> = {}): OperationContext {
  return {
    fiscalYear: aFiscalYear(),
    categories: assignableCategories([]),
    now: NOW,
    mutationId: null,
    customerId: null,
    ...overrides,
  };
}

export const saleInput = (overrides: Partial<SaleInput> = {}): SaleInput => ({
  type: "SALE",
  date: "2026-03-10",
  paymentMethod: "MTN_MOMO",
  product: "Riz 25 kg",
  quantity: 2,
  unitPrice: 15000,
  ...overrides,
});

export const purchaseInput = (overrides: Partial<PurchaseInput> = {}): PurchaseInput => ({
  type: "PURCHASE",
  date: "2026-03-05",
  paymentMethod: "CASH",
  supplier: "Grossiste du marché",
  amount: 12000,
  categoryCode: "601",
  ...overrides,
});

export const expenseInput = (overrides: Partial<ExpenseInput> = {}): ExpenseInput => ({
  type: "EXPENSE",
  date: "2026-03-20",
  paymentMethod: "ORANGE_MONEY",
  label: "Facture d'électricité",
  amount: 8000,
  categoryCode: "605",
  ...overrides,
});

/** Builds an operation through the real domain rules, then applies test overrides. */
export function makeOperation(
  input: OperationInput = saleInput(),
  overrides: Partial<Operation> = {},
  id = "op-1",
): Operation {
  const operation = createOperation({ ...operationContext(), id, businessId: BUSINESS_ID, input });
  return { ...operation, ...overrides } as Operation;
}

export function aReceipt(id = "receipt01", extension = "jpg"): Receipt {
  return buildReceipt({
    ownerId: OWNER_ID,
    storagePath: `users/${OWNER_ID}/receipts/${id}.${extension}`,
    contentType: "image/jpeg",
    sizeBytes: 1000,
    now: NOW,
  });
}

export function anAlert(overrides: Partial<Alert> = {}): Alert {
  return {
    id: "fy-2026__MISSING_RECEIPT__op-1",
    fiscalYearId: "fy-2026",
    key: "MISSING_RECEIPT__op-1",
    code: "MISSING_RECEIPT",
    severity: "WARNING",
    message: "L'achat « Grossiste du marché » n'a pas de justificatif",
    operationId: "op-1",
    resolved: false,
    createdAt: NOW,
    resolvedAt: null,
    ...overrides,
  };
}
