import { assertAcceptsOperations } from "../../../domain/business/fiscal-year";
import { conflictError } from "../../../domain/shared/errors";
import { assignableCategories } from "../../../domain/operations/category";
import { assertClientId, createOperation, OperationInput } from "../../../domain/operations/operation";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { CategoryRepository, CustomerRepository, OperationRepository } from "../../ports/operations";
import { Clock, IdGenerator } from "../../ports/system";
import { loadFiscalYear, markFiscalYearChanged, OperationResult, resolveCustomerId } from "./support";

export interface OperationDeps {
  businesses: BusinessRepository;
  fiscalYears: FiscalYearRepository;
  operations: OperationRepository;
  categories: CategoryRepository;
  customers: CustomerRepository;
  ids: IdGenerator;
  clock: Clock;
}

/**
 * UC4 / UC5: records a sale, a purchase or an expense.
 *
 * The phone chooses `operationId` (it works offline). Sending the same operation again, because
 * a connection dropped halfway, returns the stored operation instead of creating a duplicate.
 */
export class CreateOperation {
  constructor(private readonly deps: OperationDeps) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    fiscalYearId: string;
    operationId: string;
    mutationId?: string | null;
    operation: OperationInput;
  }): Promise<OperationResult> {
    const { ownerId, businessId } = input;
    const { operations, categories, fiscalYears, clock } = this.deps;

    const operationId = assertClientId(input.operationId, "operationId");
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, input.fiscalYearId);

    const existing = await operations.find(ownerId, businessId, operationId);
    if (existing !== null) {
      if (existing.fiscalYearId !== fiscalYear.id) {
        throw conflictError("OPERATION_ID_IN_USE", "Cet identifiant est déjà utilisé par une autre opération");
      }
      return { operation: existing, fiscalYearStatus: fiscalYear.status };
    }

    assertAcceptsOperations(fiscalYear);
    const now = clock.now();
    const customs = await categories.listCustom(ownerId, businessId);
    const operation = createOperation({
      id: operationId,
      businessId,
      input: input.operation,
      fiscalYear,
      categories: assignableCategories(customs),
      now,
      mutationId: input.mutationId ?? null,
      // Resolved after validation so that an invalid sale never creates a customer.
      customerId: null,
    });

    // Validation passed: now the customer can be found or created, and the sale linked to it.
    const customerId = await resolveCustomerId(this.deps, ownerId, businessId, input.operation);
    const stored = customerId === null ? operation : ({ ...operation, customerId } as typeof operation);

    await operations.save(ownerId, stored);
    const updatedYear = await markFiscalYearChanged(fiscalYears, ownerId, fiscalYear, now);
    return { operation: stored, fiscalYearStatus: updatedYear.status };
  }
}
