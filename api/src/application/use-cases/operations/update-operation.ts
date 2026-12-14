import { assignableCategories } from "../../../domain/operations/category";
import { cancelOperation, OperationInput, updateOperation } from "../../../domain/operations/operation";
import { OperationDeps } from "./create-operation";
import { loadFiscalYear, loadOperation, markFiscalYearChanged, OperationResult, resolveCustomerId } from "./support";

/**
 * UC7: edits an operation. Replaying the same `mutationId` (a retried request) changes nothing.
 */
export class UpdateOperation {
  constructor(private readonly deps: OperationDeps) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    operationId: string;
    mutationId?: string | null;
    operation: OperationInput;
  }): Promise<OperationResult> {
    const { ownerId, businessId } = input;
    const { operations, categories, fiscalYears, clock } = this.deps;

    const existing = await loadOperation(operations, ownerId, businessId, input.operationId);
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, existing.fiscalYearId);

    const mutationId = input.mutationId ?? null;
    if (mutationId !== null && existing.lastMutationId === mutationId) {
      return { operation: existing, fiscalYearStatus: fiscalYear.status };
    }

    const now = clock.now();
    const customs = await categories.listCustom(ownerId, businessId);
    const draft = updateOperation(
      existing,
      { fiscalYear, categories: assignableCategories(customs), now, mutationId, customerId: null },
      input.operation,
    );

    const customerId = await resolveCustomerId(this.deps, ownerId, businessId, input.operation);
    const updated = customerId === null ? draft : ({ ...draft, customerId } as typeof draft);

    await operations.save(ownerId, updated);
    const updatedYear = await markFiscalYearChanged(fiscalYears, ownerId, fiscalYear, now);
    return { operation: updated, fiscalYearStatus: updatedYear.status };
  }
}

/** UC7: cancels an operation. It stays on record but leaves every total. Idempotent. */
export class CancelOperation {
  constructor(private readonly deps: OperationDeps) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    operationId: string;
    mutationId?: string | null;
    reason?: string | null;
  }): Promise<OperationResult> {
    const { ownerId, businessId } = input;
    const { operations, fiscalYears, clock } = this.deps;

    const existing = await loadOperation(operations, ownerId, businessId, input.operationId);
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, existing.fiscalYearId);

    const now = clock.now();
    const cancelled = cancelOperation(existing, {
      fiscalYear,
      now,
      mutationId: input.mutationId ?? null,
      reason: input.reason,
    });
    if (cancelled === existing) return { operation: existing, fiscalYearStatus: fiscalYear.status };

    await operations.save(ownerId, cancelled);
    const updatedYear = await markFiscalYearChanged(fiscalYears, ownerId, fiscalYear, now);
    return { operation: cancelled, fiscalYearStatus: updatedYear.status };
  }
}
