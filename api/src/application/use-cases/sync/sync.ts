import { DomainError } from "../../../domain/shared/errors";
import { formatChangeCursor, parseChangeCursor } from "../../../domain/sync/change-cursor";
import { Operation, OperationInput } from "../../../domain/operations/operation";
import { FiscalYearStatus } from "../../../domain/business/fiscal-year";
import { BusinessRepository } from "../../ports/business";
import { OperationRepository } from "../../ports/operations";
import { Clock } from "../../ports/system";
import { requireBusiness } from "../business/business-access";
import { CreateOperation } from "../operations/create-operation";
import { CancelOperation, UpdateOperation } from "../operations/update-operation";

export const MAX_SYNC_MUTATIONS = 100;
export const MAX_PULL_LIMIT = 200;
export const DEFAULT_PULL_LIMIT = 100;

export type SyncMutation =
  | { kind: "CREATE"; fiscalYearId: string; operationId: string; mutationId?: string | null; operation: OperationInput }
  | { kind: "UPDATE"; operationId: string; mutationId?: string | null; operation: OperationInput }
  | { kind: "CANCEL"; operationId: string; mutationId?: string | null; reason?: string | null };

export type SyncOutcome =
  | { index: number; operationId: string; status: "APPLIED"; operation: Operation; fiscalYearStatus: FiscalYearStatus }
  | {
      index: number;
      operationId: string;
      status: "REJECTED";
      error: { code: string; message: string; field?: string };
      /** What the server holds now (null if nothing): the app replaces its local copy with it. */
      operation: Operation | null;
    };

/**
 * UC14, push: applies the changes made offline, in the order sent. Every change is independent:
 * a rejected one never blocks the others. The server is the authority: each applied change gets
 * the next `version`, a cancelled operation stays cancelled, and replaying a change (same
 * `operationId` for a creation, same `mutationId` for an edit) is harmless.
 */
export class SyncOperations {
  constructor(
    private readonly deps: {
      businesses: BusinessRepository;
      operations: OperationRepository;
      createOperation: CreateOperation;
      updateOperation: UpdateOperation;
      cancelOperation: CancelOperation;
    },
  ) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    mutations: readonly SyncMutation[];
  }): Promise<{ results: SyncOutcome[] }> {
    const { ownerId, businessId } = input;
    const { businesses, operations, createOperation, updateOperation, cancelOperation } = this.deps;
    await requireBusiness(businesses, ownerId, businessId);

    const results: SyncOutcome[] = [];
    for (const [index, mutation] of input.mutations.entries()) {
      try {
        const common = { ownerId, businessId, operationId: mutation.operationId, mutationId: mutation.mutationId };
        const result =
          mutation.kind === "CREATE"
            ? await createOperation.execute({
                ...common,
                fiscalYearId: mutation.fiscalYearId,
                operation: mutation.operation,
              })
            : mutation.kind === "UPDATE"
              ? await updateOperation.execute({ ...common, operation: mutation.operation })
              : await cancelOperation.execute({ ...common, reason: mutation.reason });
        results.push({ index, operationId: mutation.operationId, status: "APPLIED", ...result });
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        const field = error.details.field;
        const current = await operations.find(ownerId, businessId, mutation.operationId).catch(() => null);
        results.push({
          index,
          operationId: mutation.operationId,
          status: "REJECTED",
          error: { code: error.code, message: error.message, ...(typeof field === "string" ? { field } : {}) },
          operation: current,
        });
      }
    }
    return { results };
  }
}

export interface PullResult {
  operations: Operation[];
  /** Send it back as `cursor` next time. Unchanged when there was nothing new. */
  cursor: string | null;
  hasMore: boolean;
  serverTime: number;
}

/** UC14, pull: the operations changed (or created) on the server since the app's cursor. */
export class PullChanges {
  constructor(
    private readonly deps: { businesses: BusinessRepository; operations: OperationRepository; clock: Clock },
  ) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    cursor?: string | null;
    limit?: number;
  }): Promise<PullResult> {
    const { ownerId, businessId } = input;
    const { businesses, operations, clock } = this.deps;
    await requireBusiness(businesses, ownerId, businessId);

    const after = parseChangeCursor(input.cursor);
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? DEFAULT_PULL_LIMIT), 1), MAX_PULL_LIMIT);
    const rows = await operations.listChangedSince(ownerId, businessId, after, limit + 1);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      operations: page,
      cursor:
        last === undefined ? (input.cursor ?? null) : formatChangeCursor({ modifiedAt: last.modifiedAt, id: last.id }),
      hasMore: rows.length > limit,
      serverTime: clock.now(),
    };
  }
}
