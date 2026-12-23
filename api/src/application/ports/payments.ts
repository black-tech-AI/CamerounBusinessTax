import { Operation } from "../../domain/operations/operation";
import { PaymentOperator, PaymentRequest, PaymentStatus } from "../../domain/payments/payment-request";

/** What the provider reports about a transaction. */
export interface ProviderTransaction {
  readonly status: PaymentStatus;
  readonly operator: PaymentOperator | null;
  /** Amount the provider says it collected (whole FCFA), when it reports one. */
  readonly amount: number | null;
  /** The operator's own transaction code, kept as the sale's payment reference. */
  readonly operatorReference: string | null;
  readonly reason: string | null;
}

/** Mobile-money collection provider (Campay). The use cases know nothing about its HTTP details. */
export interface PaymentProvider {
  /** Sends the payment prompt to the payer's phone. `externalReference` is our request id. */
  collect(params: {
    externalReference: string;
    amount: number;
    payerPhone: string;
    description: string;
  }): Promise<{ providerReference: string; operator: PaymentOperator | null }>;
  /** Reads a transaction back from the provider. */
  transaction(providerReference: string): Promise<ProviderTransaction>;
  /** True when a callback's `signature` was really produced with our webhook key. */
  isGenuineCallback(signature: string): boolean;
}

export type CreateOutcome = "CREATED" | "ID_TAKEN" | "PENDING_EXISTS";

export interface PaymentRequestRepository {
  /** Stores a new request. Refuses a second request for an id already used, or a second pending one for the sale. */
  create(request: PaymentRequest): Promise<CreateOutcome>;
  find(ownerId: string, businessId: string, requestId: string): Promise<PaymentRequest | null>;
  /** The most recent request of the sale, whatever its state. */
  findLatest(ownerId: string, businessId: string, operationId: string): Promise<PaymentRequest | null>;
  /** Used by the provider callback, which does not know the owner. */
  findByProviderReference(providerReference: string): Promise<PaymentRequest | null>;
  /** Stores the provider's reference once the prompt has been sent (or the failure if it was refused). */
  update(request: PaymentRequest): Promise<void>;
  /**
   * Locks the request and its sale, lets `decide` compute the new state, and stores both in ONE
   * transaction, so that a payment is applied to the sale exactly once. `decide` returns null to change nothing.
   */
  settle(
    ownerId: string,
    businessId: string,
    requestId: string,
    decide: (
      request: PaymentRequest,
      operation: Operation | null,
    ) => { request: PaymentRequest; operation?: Operation } | null,
  ): Promise<{ request: PaymentRequest; operation: Operation | null; changed: boolean } | null>;
}

export interface PaymentsSettings {
  readonly provider: "CAMPAY";
  /** True when the provider runs in its demonstration environment (fake money). */
  readonly demo: boolean;
  readonly currency: "XAF";
}
