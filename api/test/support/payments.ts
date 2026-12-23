import { createHmac } from "node:crypto";
import {
  CreateOutcome,
  PaymentProvider,
  PaymentRequestRepository,
  ProviderTransaction,
} from "../../src/application/ports/payments";
import { ProviderRefusal, ProviderUnavailable } from "../../src/application/use-cases/payments/payments";
import { Operation } from "../../src/domain/operations/operation";
import { PaymentOperator, PaymentRequest } from "../../src/domain/payments/payment-request";
import { PaymentPorts } from "../../src/interface/container";
import { InMemoryOperations } from "./in-memory";

export const CALLBACK_SECRET = "callback-secret-123456";
export const WEBHOOK_KEY = "test-webhook-key";

/** Scriptable stand-in for Campay (tests only). */
export class FakePaymentProvider implements PaymentProvider {
  readonly collected: { externalReference: string; amount: number; payerPhone: string; description: string }[] = [];
  readonly transactions = new Map<string, ProviderTransaction>();
  failNextCollect: Error | null = null;
  transactionError: Error | null = null;
  operator: PaymentOperator | null = "MTN";
  private counter = 0;

  async collect(params: { externalReference: string; amount: number; payerPhone: string; description: string }) {
    if (this.failNextCollect) {
      const error = this.failNextCollect;
      this.failNextCollect = null;
      throw error;
    }
    this.collected.push(params);
    const providerReference = `campay-ref-${(this.counter += 1)}`;
    this.transactions.set(providerReference, this.pending());
    return { providerReference, operator: this.operator };
  }

  async transaction(providerReference: string): Promise<ProviderTransaction> {
    if (this.transactionError) throw this.transactionError;
    const found = this.transactions.get(providerReference);
    if (!found) throw new ProviderUnavailable("unknown reference");
    return found;
  }

  isGenuineCallback(signature: string): boolean {
    return signature.startsWith("valid.");
  }

  pending(): ProviderTransaction {
    return { status: "PENDING", operator: this.operator, amount: null, operatorReference: null, reason: null };
  }

  /** The customer confirms (or refuses) on the phone. */
  settle(providerReference: string, patch: Partial<ProviderTransaction>) {
    this.transactions.set(providerReference, { ...this.pending(), ...patch });
  }
}

export const refusal = (code: string) => new ProviderRefusal(code, `refused ${code}`);
export const unavailable = () => new ProviderUnavailable("down");

export function signCallback(payload: object, key = WEBHOOK_KEY): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const head = part({ alg: "HS256", typ: "JWT" });
  const body = part(payload);
  const signature = createHmac("sha256", key).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${signature}`;
}

export class InMemoryPaymentRequests implements PaymentRequestRepository {
  readonly store = new Map<string, PaymentRequest>();
  constructor(private readonly operations: InMemoryOperations) {}
  private key = (owner: string, id: string) => `${owner}/${id}`;

  async create(request: PaymentRequest): Promise<CreateOutcome> {
    if (this.store.has(this.key(request.ownerId, request.id))) return "ID_TAKEN";
    const pending = [...this.store.values()].some(
      (r) =>
        r.ownerId === request.ownerId &&
        r.businessId === request.businessId &&
        r.operationId === request.operationId &&
        r.status === "PENDING",
    );
    if (pending) return "PENDING_EXISTS";
    this.store.set(this.key(request.ownerId, request.id), request);
    return "CREATED";
  }
  async find(ownerId: string, businessId: string, requestId: string) {
    const found = this.store.get(this.key(ownerId, requestId));
    return found && found.businessId === businessId ? found : null;
  }
  async findLatest(ownerId: string, businessId: string, operationId: string) {
    return (
      [...this.store.values()]
        .filter((r) => r.ownerId === ownerId && r.businessId === businessId && r.operationId === operationId)
        .sort((a, b) => b.createdAt - a.createdAt)[0] ?? null
    );
  }
  async findByProviderReference(providerReference: string) {
    return [...this.store.values()].find((r) => r.providerReference === providerReference) ?? null;
  }
  async update(request: PaymentRequest) {
    this.store.set(this.key(request.ownerId, request.id), request);
  }
  async settle(
    ownerId: string,
    businessId: string,
    requestId: string,
    decide: (
      request: PaymentRequest,
      operation: Operation | null,
    ) => { request: PaymentRequest; operation?: Operation } | null,
  ) {
    const request = await this.find(ownerId, businessId, requestId);
    if (!request) return null;
    const operation = await this.operations.find(ownerId, businessId, request.operationId);
    const decision = decide(request, operation);
    if (decision === null) return { request, operation, changed: false };
    this.store.set(this.key(ownerId, requestId), decision.request);
    if (decision.operation) await this.operations.save(ownerId, decision.operation);
    return { request: decision.request, operation: decision.operation ?? operation, changed: true };
  }
}

export function createPaymentPorts(operations: InMemoryOperations) {
  const provider = new FakePaymentProvider();
  const requests = new InMemoryPaymentRequests(operations);
  const ports: PaymentPorts = {
    provider,
    requests,
    settings: { provider: "CAMPAY", demo: true, currency: "XAF" },
    callbackSecret: CALLBACK_SECRET,
  };
  return { ports, provider, requests };
}
