import { PaymentMethod } from "../operations/payment-method";
import { Operation, Sale, amountToCollect } from "../operations/operation";
import { assertAcceptsOperations, FiscalYear } from "../business/fiscal-year";
import { conflictError, preconditionError } from "../shared/errors";

export type PaymentStatus = "PENDING" | "SUCCESSFUL" | "FAILED";
export type PaymentOperator = "MTN" | "ORANGE";

/** A request sent to the customer's phone to collect (part of) a sale. Money is whole FCFA (XAF). */
export interface PaymentRequest {
  /** Chosen by the app (retrying the same id never sends a second request). */
  readonly id: string;
  readonly ownerId: string;
  readonly businessId: string;
  readonly operationId: string;
  /** Customer's number, E.164 (`+2376…`). */
  readonly payerPhone: string;
  readonly amount: number;
  readonly currency: "XAF";
  readonly operator: PaymentOperator | null;
  readonly status: PaymentStatus;
  /** Why it failed, or a note on the outcome. */
  readonly reason: string | null;
  /** Reference given by the provider (Campay), used to read the transaction back. */
  readonly providerReference: string | null;
  readonly createdAt: number;
  readonly modifiedAt: number;
}

export const OPERATOR_PAYMENT_METHOD: Record<PaymentOperator, PaymentMethod> = {
  MTN: "MTN_MOMO",
  ORANGE: "ORANGE_MONEY",
};

/** A payment can be requested for an active sale of a fiscal year that still accepts operations. */
export function assertPayable(operation: Operation, fiscalYear: FiscalYear): Sale {
  if (operation.type !== "SALE" || operation.status !== "ACTIVE") {
    throw preconditionError("OPERATION_NOT_PAYABLE", "Seules les ventes en cours peuvent être encaissées");
  }
  assertAcceptsOperations(fiscalYear);
  if (amountToCollect(operation) <= 0) {
    throw preconditionError(
      "NOTHING_TO_COLLECT",
      "Cette vente est déjà encaissée en totalité. Enregistrez la vente avec un montant encaissé inférieur au total pour demander le reste",
    );
  }
  return operation;
}

export function createPaymentRequest(params: {
  id: string;
  ownerId: string;
  sale: Sale;
  payerPhone: string;
  now: number;
}): PaymentRequest {
  return {
    id: params.id,
    ownerId: params.ownerId,
    businessId: params.sale.businessId,
    operationId: params.sale.id,
    payerPhone: params.payerPhone,
    amount: amountToCollect(params.sale),
    currency: "XAF",
    operator: null,
    status: "PENDING",
    reason: null,
    providerReference: null,
    createdAt: params.now,
    modifiedAt: params.now,
  };
}

export const pendingExists = (requestId: string) =>
  conflictError("PAYMENT_ALREADY_PENDING", "Un paiement est déjà en attente pour cette vente", { requestId });

/** Only a pending request can reach a final state; a final state never changes again. */
export function finish(
  request: PaymentRequest,
  outcome: { status: "SUCCESSFUL" | "FAILED"; operator: PaymentOperator | null; reason: string | null; now: number },
): PaymentRequest {
  if (request.status !== "PENDING") return request;
  return {
    ...request,
    status: outcome.status,
    operator: outcome.operator ?? request.operator,
    reason: outcome.reason,
    modifiedAt: outcome.now,
  };
}
