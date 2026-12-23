import { Pool } from "pg";
import { CreateOutcome, PaymentRequestRepository } from "../../application/ports/payments";
import { Operation } from "../../domain/operations/operation";
import { PaymentRequest } from "../../domain/payments/payment-request";
import { inTransaction } from "./pool";

type Row = { data: PaymentRequest };

const UNIQUE_VIOLATION = "23505";

export class PostgresPaymentRequestRepository implements PaymentRequestRepository {
  constructor(private readonly pool: Pool) {}

  async create(request: PaymentRequest): Promise<CreateOutcome> {
    try {
      await this.pool.query(
        `insert into public.payment_requests (owner_id, business_id, id, operation_id, status, provider_reference, data)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [
          request.ownerId,
          request.businessId,
          request.id,
          request.operationId,
          request.status,
          request.providerReference,
          JSON.stringify(request),
        ],
      );
      return "CREATED";
    } catch (error) {
      const failure = error as { code?: string; constraint?: string };
      if (failure.code !== UNIQUE_VIOLATION) throw error;
      return failure.constraint === "payment_requests_one_pending_idx" ? "PENDING_EXISTS" : "ID_TAKEN";
    }
  }

  async find(ownerId: string, businessId: string, requestId: string): Promise<PaymentRequest | null> {
    const { rows } = await this.pool.query<Row>(
      "select data from public.payment_requests where owner_id = $1 and business_id = $2 and id = $3",
      [ownerId, businessId, requestId],
    );
    return rows[0]?.data ?? null;
  }

  async findLatest(ownerId: string, businessId: string, operationId: string): Promise<PaymentRequest | null> {
    const { rows } = await this.pool.query<Row>(
      `select data from public.payment_requests
        where owner_id = $1 and business_id = $2 and operation_id = $3
        order by (data->>'createdAt')::bigint desc, id desc limit 1`,
      [ownerId, businessId, operationId],
    );
    return rows[0]?.data ?? null;
  }

  async findByProviderReference(providerReference: string): Promise<PaymentRequest | null> {
    const { rows } = await this.pool.query<Row>(
      "select data from public.payment_requests where provider_reference = $1",
      [providerReference],
    );
    return rows[0]?.data ?? null;
  }

  async update(request: PaymentRequest): Promise<void> {
    await this.pool.query(
      `update public.payment_requests set status = $4, provider_reference = $5, data = $6
        where owner_id = $1 and business_id = $2 and id = $3`,
      [
        request.ownerId,
        request.businessId,
        request.id,
        request.status,
        request.providerReference,
        JSON.stringify(request),
      ],
    );
  }

  settle(
    ownerId: string,
    businessId: string,
    requestId: string,
    decide: (
      request: PaymentRequest,
      operation: Operation | null,
    ) => { request: PaymentRequest; operation?: Operation } | null,
  ) {
    return inTransaction(this.pool, async (client) => {
      const found = await client.query<Row>(
        "select data from public.payment_requests where owner_id = $1 and business_id = $2 and id = $3 for update",
        [ownerId, businessId, requestId],
      );
      if (!found.rows[0]) return null;
      const request = found.rows[0].data;
      const sale = await client.query<{ data: Operation }>(
        "select data from public.operations where owner_id = $1 and business_id = $2 and id = $3 for update",
        [ownerId, businessId, request.operationId],
      );
      const operation = sale.rows[0]?.data ?? null;

      const decision = decide(request, operation);
      if (decision === null) return { request, operation, changed: false };

      await client.query(
        `update public.payment_requests set status = $4, provider_reference = $5, data = $6
          where owner_id = $1 and business_id = $2 and id = $3`,
        [
          ownerId,
          businessId,
          requestId,
          decision.request.status,
          decision.request.providerReference,
          JSON.stringify(decision.request),
        ],
      );
      if (decision.operation) {
        await client.query(
          "update public.operations set data = $4 where owner_id = $1 and business_id = $2 and id = $3",
          [ownerId, businessId, decision.operation.id, JSON.stringify(decision.operation)],
        );
      }
      return { request: decision.request, operation: decision.operation ?? operation, changed: true };
    });
  }
}
