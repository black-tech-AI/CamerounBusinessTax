import { DomainError, notFoundError, unavailableError, validationError } from "../../../domain/shared/errors";
import { normalizePhoneNumber } from "../../../domain/auth/phone-number";
import { Operation, Sale, applyOnlinePayment, assertClientId } from "../../../domain/operations/operation";
import {
  OPERATOR_PAYMENT_METHOD,
  PaymentRequest,
  assertPayable,
  createPaymentRequest,
  finish,
  pendingExists,
} from "../../../domain/payments/payment-request";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { OperationRepository } from "../../ports/operations";
import { PaymentProvider, PaymentRequestRepository, PaymentsSettings, ProviderTransaction } from "../../ports/payments";
import { Clock } from "../../ports/system";
import { loadFiscalYear, loadOperation, markFiscalYearChanged } from "../operations/support";

export interface PaymentDeps {
  businesses: BusinessRepository;
  fiscalYears: FiscalYearRepository;
  operations: OperationRepository;
  requests: PaymentRequestRepository;
  provider: PaymentProvider;
  settings: PaymentsSettings;
  clock: Clock;
}

export interface PaymentView {
  paymentRequest: PaymentRequest | null;
  operation: Operation;
}

/** Error codes of the provider (Campay) that the app can act on. */
const PROVIDER_REFUSALS: Record<string, () => DomainError> = {
  ER101: () => validationError("INVALID_PAYER_PHONE", "Ce numéro ne semble pas correct", { field: "payerPhone" }),
  ER102: () => validationError("UNSUPPORTED_OPERATOR", "Seuls MTN et Orange sont acceptés", { field: "payerPhone" }),
};

/** Raised by the provider adapter when the provider refused the request itself. */
export class ProviderRefusal extends Error {
  constructor(
    readonly providerCode: string,
    message: string,
  ) {
    super(message);
    this.name = "ProviderRefusal";
  }
}

/** Raised by the provider adapter when it could not be reached or answered something unusable. */
export class ProviderUnavailable extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ProviderUnavailable";
  }
}

export const providerUnavailable = () =>
  unavailableError("PAYMENT_PROVIDER_UNAVAILABLE", "Le service de paiement est indisponible, réessayez plus tard");

/**
 * Brings a pending request up to date with the provider and, when it succeeded, applies the money to
 * the sale. Used by both the status read and the provider callback. The provider is the source of truth:
 * nothing is believed unless it comes from reading the transaction back.
 */
async function refreshFromProvider(deps: PaymentDeps, request: PaymentRequest): Promise<PaymentRequest> {
  if (request.status !== "PENDING" || request.providerReference === null) return request;

  let transaction: ProviderTransaction;
  try {
    transaction = await deps.provider.transaction(request.providerReference);
  } catch (error) {
    if (error instanceof ProviderUnavailable) return request; // still pending, ask again later
    throw error;
  }
  if (transaction.status === "PENDING") return request;

  const now = deps.clock.now();
  const mismatch =
    transaction.status === "SUCCESSFUL" && transaction.amount !== null && transaction.amount !== request.amount;
  const result = await deps.requests.settle(request.ownerId, request.businessId, request.id, (current, operation) => {
    if (current.status !== "PENDING") return null;
    if (transaction.status === "FAILED" || mismatch) {
      const reason = mismatch ? `AMOUNT_MISMATCH:${transaction.amount}` : (transaction.reason ?? "FAILED");
      return { request: finish(current, { status: "FAILED", operator: transaction.operator, reason, now }) };
    }
    const done = finish(current, { status: "SUCCESSFUL", operator: transaction.operator, reason: null, now });
    if (operation === null || operation.type !== "SALE" || operation.status !== "ACTIVE") {
      // The money was really paid: keep the fact, but there is no active sale to credit.
      return { request: { ...done, reason: "SALE_NOT_ACTIVE" } };
    }
    const method = done.operator ? OPERATOR_PAYMENT_METHOD[done.operator] : operation.paymentMethod;
    const updated: Sale = applyOnlinePayment(operation, {
      amount: current.amount,
      method,
      reference: transaction.operatorReference ?? request.providerReference,
      now,
    });
    return { request: done, operation: updated };
  });
  if (result === null) return request;

  if (result.changed && result.operation !== null && result.request.status === "SUCCESSFUL") {
    const year = await deps.fiscalYears.find(request.ownerId, request.businessId, result.operation.fiscalYearId);
    if (year) await markFiscalYearChanged(deps.fiscalYears, request.ownerId, year, now);
  }
  return result.request;
}

/** UC16: asks the customer's phone to pay (the remaining part of) a sale. */
export class RequestPayment {
  constructor(private readonly deps: PaymentDeps) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    operationId: string;
    requestId: unknown;
    payerPhone: unknown;
  }): Promise<PaymentView> {
    const { ownerId, businessId } = input;
    const { requests, provider, clock } = this.deps;
    const requestId = assertClientId(input.requestId, "requestId");

    const operation = await loadOperation(this.deps.operations, ownerId, businessId, input.operationId);

    // Replaying the same request id returns that request (it never sends a second prompt).
    const known = await requests.find(ownerId, businessId, requestId);
    if (known) {
      if (known.operationId !== operation.id) {
        throw validationError("INVALID_ID", "Cet identifiant a déjà servi pour une autre vente", {
          field: "requestId",
        });
      }
      return { paymentRequest: await refreshFromProvider(this.deps, known), operation: await this.reload(known) };
    }

    const payerPhone = normalizePhoneNumber(input.payerPhone);
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, operation.fiscalYearId);
    const sale = assertPayable(operation, fiscalYear);

    // A pending request is first brought up to date: it may already be over.
    const latest = await requests.findLatest(ownerId, businessId, sale.id);
    if (latest?.status === "PENDING") {
      const refreshed = await refreshFromProvider(this.deps, latest);
      if (refreshed.status === "PENDING") throw pendingExists(refreshed.id);
    }
    const current = await loadOperation(this.deps.operations, ownerId, businessId, sale.id);
    const payable = assertPayable(current, fiscalYear);

    const draft = createPaymentRequest({ id: requestId, ownerId, sale: payable, payerPhone, now: clock.now() });
    const outcome = await requests.create(draft);
    if (outcome === "PENDING_EXISTS") {
      const other = await requests.findLatest(ownerId, businessId, sale.id);
      throw pendingExists(other?.id ?? requestId);
    }
    if (outcome === "ID_TAKEN") {
      const again = await requests.find(ownerId, businessId, requestId);
      if (again) return { paymentRequest: again, operation: current };
    }

    try {
      const sent = await provider.collect({
        externalReference: draft.id,
        amount: draft.amount,
        payerPhone: draft.payerPhone,
        description: `Vente ${sale.product}`.slice(0, 100),
      });
      const withReference = {
        ...draft,
        providerReference: sent.providerReference,
        operator: sent.operator,
        modifiedAt: clock.now(),
      };
      await requests.update(withReference);
      return { paymentRequest: withReference, operation: current };
    } catch (error) {
      const refusal = error instanceof ProviderRefusal ? error : null;
      const failed = finish(draft, {
        status: "FAILED",
        operator: null,
        reason: refusal ? refusal.providerCode : "PROVIDER_UNAVAILABLE",
        now: clock.now(),
      });
      await requests.update(failed);
      if (refusal) throw (PROVIDER_REFUSALS[refusal.providerCode] ?? providerUnavailable)();
      if (error instanceof ProviderUnavailable) throw providerUnavailable();
      throw error;
    }
  }

  private async reload(request: PaymentRequest): Promise<Operation> {
    return loadOperation(this.deps.operations, request.ownerId, request.businessId, request.operationId);
  }
}

/** UC16: the app polls this. It reads the transaction back from the provider while it is pending. */
export class GetPaymentStatus {
  constructor(private readonly deps: PaymentDeps) {}

  async execute(input: { ownerId: string; businessId: string; operationId: string }): Promise<PaymentView> {
    const { ownerId, businessId } = input;
    const operation = await loadOperation(this.deps.operations, ownerId, businessId, input.operationId);
    const latest = await this.deps.requests.findLatest(ownerId, businessId, operation.id);
    if (latest === null) return { paymentRequest: null, operation };
    const paymentRequest = await refreshFromProvider(this.deps, latest);
    return {
      paymentRequest,
      operation: await loadOperation(this.deps.operations, ownerId, businessId, operation.id),
    };
  }
}

/**
 * The provider's callback only says "something changed": it is checked (signature when present) and then
 * the transaction is read back from the provider. A forged or replayed callback can therefore change nothing.
 */
export class HandlePaymentCallback {
  constructor(private readonly deps: PaymentDeps) {}

  async execute(input: { reference: unknown; signature: unknown }): Promise<void> {
    if (typeof input.reference !== "string" || input.reference === "") return;
    if (typeof input.signature === "string" && !this.deps.provider.isGenuineCallback(input.signature)) return;
    const request = await this.deps.requests.findByProviderReference(input.reference);
    if (request === null) return;
    await refreshFromProvider(this.deps, request);
  }
}

export const requireSettings = <T>(value: T | undefined): T => {
  if (value === undefined) {
    throw notFoundError("PAYMENTS_DISABLED", "Les paiements ne sont pas activés");
  }
  return value;
};
