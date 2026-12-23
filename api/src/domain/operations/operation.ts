import { assertAmount, assertNonNegativeAmount, assertQuantity } from "../shared/amount";
import { assertCalendarDate, CalendarDate, isWithin } from "../shared/calendar-date";
import { preconditionError, validationError } from "../shared/errors";
import { optionalText, requiredText } from "../shared/text";
import { assertAcceptsOperations, FiscalYear } from "../business/fiscal-year";
import { assertCategoryFor, Category, CategoryType, DEFAULT_SALE_CATEGORY_CODE } from "./category";
import { assertPaymentMethod, PaymentMethod } from "./payment-method";
import { MAX_RECEIPT_BYTES, Receipt } from "./receipt";

export type OperationType = CategoryType;
export type OperationStatus = "ACTIVE" | "CANCELLED";

export const MAX_RECEIPTS_PER_OPERATION = 5;

/**
 * Operations are named by the phone (it creates them offline), so the format is checked:
 * 8 to 64 letters, digits, `-` or `_` (a UUID fits).
 */
export function assertClientId(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(value)) {
    throw validationError("INVALID_ID", "Cet identifiant n'est pas valide", { field });
  }
  return value;
}

interface OperationBase {
  readonly id: string;
  readonly businessId: string;
  readonly fiscalYearId: string;
  readonly date: CalendarDate;
  /** Whole FCFA. For a sale it is always quantity x unit price. */
  readonly amount: number;
  readonly paymentMethod: PaymentMethod;
  /** Null only for a purchase or expense whose category is still to be chosen. */
  readonly categoryCode: string | null;
  readonly receipts: readonly Receipt[];
  readonly status: OperationStatus;
  readonly cancelledAt: number | null;
  readonly cancelReason: string | null;
  /** Starts at 1 and grows by one on every change made on the server. */
  readonly version: number;
  /** Identifier of the last client mutation applied: lets a retried request be recognised. */
  readonly lastMutationId: string | null;
  readonly createdAt: number;
  readonly modifiedAt: number;
}

export interface Sale extends OperationBase {
  readonly type: "SALE";
  readonly customerId: string | null;
  readonly customerName: string | null;
  readonly product: string;
  readonly quantity: number;
  readonly unitPrice: number;
  /** Amount actually collected, when it differs from the total (null = collected in full). */
  readonly amountReceived: number | null;
  /** Part of the sale collected through the mobile-money provider (DECISIONS D53). Absent = 0. */
  readonly onlinePaid?: number;
  /** Provider transaction reference of the last online payment collected for this sale. */
  readonly paymentReference?: string | null;
}

export interface Purchase extends OperationBase {
  readonly type: "PURCHASE";
  readonly supplier: string;
  readonly description: string | null;
}

export interface Expense extends OperationBase {
  readonly type: "EXPENSE";
  readonly label: string;
}

export type Operation = Sale | Purchase | Expense;

// ---------------------------------------------------------------- inputs

interface CommonInput {
  date: string;
  paymentMethod: string;
  categoryCode?: string | null;
}

export interface SaleInput extends CommonInput {
  type: "SALE";
  product: string;
  quantity: number;
  unitPrice: number;
  amountReceived?: number | null;
  customerName?: string | null;
  /** Only used to fill in the customer record; it is not stored on the sale itself. */
  customerPhone?: string | null;
}

export interface PurchaseInput extends CommonInput {
  type: "PURCHASE";
  supplier: string;
  amount: number;
  description?: string | null;
}

export interface ExpenseInput extends CommonInput {
  type: "EXPENSE";
  label: string;
  amount: number;
}

export type OperationInput = SaleInput | PurchaseInput | ExpenseInput;

export interface OperationContext {
  readonly fiscalYear: FiscalYear;
  /** Categories that may be assigned (system + active custom ones). */
  readonly categories: readonly Category[];
  readonly now: number;
  readonly mutationId: string | null;
  /** Customer matched or created by the application layer for a sale. */
  readonly customerId: string | null;
}

// ------------------------------------------------------------ validation

type Common = Omit<OperationBase, "amount">;

type Specifics =
  | {
      type: "SALE";
      amount: number;
      product: string;
      quantity: number;
      unitPrice: number;
      amountReceived: number | null;
      customerName: string | null;
    }
  | { type: "PURCHASE"; amount: number; supplier: string; description: string | null }
  | { type: "EXPENSE"; amount: number; label: string };

function validateCommon(input: OperationInput, ctx: OperationContext, keepCategoryCode: string | null = null) {
  assertAcceptsOperations(ctx.fiscalYear);

  const date = assertCalendarDate(input.date, "date");
  if (!isWithin(date, ctx.fiscalYear.startDate, ctx.fiscalYear.endDate)) {
    throw validationError("DATE_OUTSIDE_FISCAL_YEAR", "Cette date est en dehors de l'exercice", { field: "date" });
  }

  const paymentMethod = assertPaymentMethod(input.paymentMethod);

  const requested = input.categoryCode ?? (input.type === "SALE" ? DEFAULT_SALE_CATEGORY_CODE : null);
  // A category archived since the operation was saved may still be kept on that operation.
  const categoryCode =
    requested === null || requested === keepCategoryCode
      ? requested
      : assertCategoryFor(input.type, requested, ctx.categories).code;

  return { date, paymentMethod, categoryCode };
}

function buildSpecifics(input: OperationInput): Specifics {
  switch (input.type) {
    case "SALE": {
      const quantity = assertQuantity(input.quantity, "quantity");
      const unitPrice = assertAmount(input.unitPrice, "unitPrice");
      const amount = assertAmount(quantity * unitPrice, "unitPrice");
      const amountReceived =
        input.amountReceived === undefined || input.amountReceived === null
          ? null
          : assertNonNegativeAmount(input.amountReceived, "amountReceived");
      if (amountReceived !== null && amountReceived > amount) {
        throw validationError("AMOUNT_RECEIVED_TOO_HIGH", "Le montant encaissé dépasse le total de la vente", {
          field: "amountReceived",
        });
      }
      return {
        type: "SALE",
        amount,
        product: requiredText(input.product, "product", 120),
        quantity,
        unitPrice,
        amountReceived,
        customerName: optionalText(input.customerName, "customerName", 120),
      };
    }
    case "PURCHASE":
      return {
        type: "PURCHASE",
        amount: assertAmount(input.amount, "amount"),
        supplier: requiredText(input.supplier, "supplier", 120),
        description: optionalText(input.description, "description", 200),
      };
    case "EXPENSE":
      return {
        type: "EXPENSE",
        amount: assertAmount(input.amount, "amount"),
        label: requiredText(input.label, "label", 120),
      };
  }
}

function assemble(common: Common, specifics: Specifics, customerId: string | null): Operation {
  switch (specifics.type) {
    case "SALE":
      return { ...common, ...specifics, customerId };
    case "PURCHASE":
      return { ...common, ...specifics };
    case "EXPENSE":
      return { ...common, ...specifics };
  }
}

// ------------------------------------------------------------- behaviour

export function createOperation(
  params: OperationContext & {
    id: string;
    businessId: string;
    input: OperationInput;
  },
): Operation {
  const { input } = params;
  const common = validateCommon(input, params);
  const specifics = buildSpecifics(input);
  return assemble(
    {
      id: params.id,
      businessId: params.businessId,
      fiscalYearId: params.fiscalYear.id,
      ...common,
      receipts: [],
      status: "ACTIVE",
      cancelledAt: null,
      cancelReason: null,
      version: 1,
      lastMutationId: params.mutationId,
      createdAt: params.now,
      modifiedAt: params.now,
    },
    specifics,
    input.type === "SALE" ? params.customerId : null,
  );
}

/** Replaces every editable field. Type, fiscal year, receipts and creation date never change. */
export function updateOperation(existing: Operation, ctx: OperationContext, input: OperationInput): Operation {
  if (existing.status === "CANCELLED") {
    throw preconditionError("OPERATION_CANCELLED", "Une opération annulée ne peut plus être modifiée");
  }
  if (existing.fiscalYearId !== ctx.fiscalYear.id) {
    throw preconditionError("FISCAL_YEAR_MISMATCH", "Cette opération appartient à un autre exercice");
  }
  if (input.type !== existing.type) {
    throw validationError("OPERATION_TYPE_CANNOT_CHANGE", "Le type d'une opération ne peut pas être modifié", {
      field: "type",
    });
  }

  const common = validateCommon(input, ctx, existing.categoryCode);
  const specifics = buildSpecifics(input);
  const updated = assemble(
    {
      id: existing.id,
      businessId: existing.businessId,
      fiscalYearId: existing.fiscalYearId,
      ...common,
      receipts: existing.receipts,
      status: existing.status,
      cancelledAt: existing.cancelledAt,
      cancelReason: existing.cancelReason,
      version: existing.version + 1,
      lastMutationId: ctx.mutationId,
      createdAt: existing.createdAt,
      modifiedAt: ctx.now,
    },
    specifics,
    input.type === "SALE" ? ctx.customerId : null,
  );
  return existing.type === "SALE" && updated.type === "SALE" ? keepOnlinePayments(existing, updated) : updated;
}

/**
 * Money collected through the provider is a fact the phone may not know yet (it could be editing the
 * sale offline): an edit cannot erase it, and its reference is kept.
 */
function keepOnlinePayments(existing: Sale, updated: Sale): Sale {
  const onlinePaid = existing.onlinePaid ?? 0;
  if (onlinePaid === 0) return updated;
  if ((updated.amountReceived ?? updated.amount) < onlinePaid) {
    throw preconditionError(
      "AMOUNT_BELOW_ONLINE_PAYMENTS",
      "Un paiement Mobile Money de cette vente a déjà été encaissé : le montant encaissé ne peut pas être inférieur",
      { onlinePaid },
    );
  }
  return { ...updated, onlinePaid, paymentReference: existing.paymentReference ?? null };
}

/** What can still be collected from the customer. A sale with no recorded gap counts as paid in full. */
export const amountToCollect = (sale: Sale): number =>
  sale.amountReceived === null ? 0 : sale.amount - sale.amountReceived;

/**
 * Records money collected by the provider on a sale. Capped at the sale total, so a payment that
 * arrives after the sale was edited can never push the received amount above it.
 */
export function applyOnlinePayment(
  sale: Sale,
  payment: { amount: number; method: PaymentMethod; reference: string | null; now: number },
): Sale {
  const received = Math.min(sale.amount, (sale.amountReceived ?? 0) + payment.amount);
  return {
    ...sale,
    amountReceived: received,
    onlinePaid: (sale.onlinePaid ?? 0) + payment.amount,
    paymentReference: payment.reference,
    paymentMethod: payment.method,
    version: sale.version + 1,
    modifiedAt: payment.now,
  };
}

/** Cancelling is idempotent. A cancelled operation stays on record but leaves every total. */
export function cancelOperation(
  existing: Operation,
  ctx: { fiscalYear: FiscalYear; now: number; mutationId: string | null; reason?: string | null },
): Operation {
  if (existing.status === "CANCELLED") return existing;
  assertAcceptsOperations(ctx.fiscalYear);
  return {
    ...existing,
    status: "CANCELLED",
    cancelledAt: ctx.now,
    cancelReason: optionalText(ctx.reason, "reason", 200),
    version: existing.version + 1,
    lastMutationId: ctx.mutationId,
    modifiedAt: ctx.now,
  };
}

const bumped = (operation: Operation, now: number, receipts: readonly Receipt[]): Operation => ({
  ...operation,
  receipts,
  version: operation.version + 1,
  modifiedAt: now,
});

function assertEditable(operation: Operation, fiscalYear: FiscalYear): void {
  if (operation.status === "CANCELLED") {
    throw preconditionError("OPERATION_CANCELLED", "Une opération annulée ne peut plus être modifiée");
  }
  assertAcceptsOperations(fiscalYear);
}

/** Attaching the same receipt twice is a no-op. */
export function addReceipt(
  operation: Operation,
  receipt: Receipt,
  ctx: { fiscalYear: FiscalYear; now: number },
): Operation {
  assertEditable(operation, ctx.fiscalYear);
  if (operation.receipts.some((existing) => existing.id === receipt.id)) return operation;
  if (operation.receipts.length >= MAX_RECEIPTS_PER_OPERATION) {
    throw preconditionError(
      "TOO_MANY_RECEIPTS",
      `Une opération accepte au plus ${MAX_RECEIPTS_PER_OPERATION} justificatifs`,
    );
  }
  if (receipt.sizeBytes > MAX_RECEIPT_BYTES) {
    throw validationError("RECEIPT_TOO_LARGE", "La photo ne doit pas dépasser 5 Mo");
  }
  return bumped(operation, ctx.now, [...operation.receipts, receipt]);
}

export function removeReceipt(
  operation: Operation,
  receiptId: string,
  ctx: { fiscalYear: FiscalYear; now: number },
): { operation: Operation; removed: Receipt } {
  assertEditable(operation, ctx.fiscalYear);
  const removed = operation.receipts.find((receipt) => receipt.id === receiptId);
  if (!removed) {
    throw validationError("RECEIPT_NOT_FOUND", "Ce justificatif n'existe pas sur cette opération", {
      field: "receiptId",
    });
  }
  const remaining = operation.receipts.filter((receipt) => receipt.id !== receiptId);
  return { operation: bumped(operation, ctx.now, remaining), removed };
}
