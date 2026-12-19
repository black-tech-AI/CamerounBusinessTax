import { allCategories } from "../../../domain/operations/category";
import { Operation } from "../../../domain/operations/operation";
import {
  OperationFilter,
  OperationPage,
  PageRequest,
  queryOperations,
} from "../../../domain/operations/operation-query";
import { computeDashboard, Dashboard } from "../../../domain/reporting/dashboard";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { CategoryRepository, OperationRepository } from "../../ports/operations";
import { requireBusiness } from "../business/business-access";
import { loadFiscalYear, loadOperation } from "./support";

interface QueryDeps {
  businesses: BusinessRepository;
  fiscalYears: FiscalYearRepository;
  operations: OperationRepository;
}

/** UC7: one operation. */
export class GetOperation {
  constructor(private readonly deps: Pick<QueryDeps, "businesses" | "operations">) {}

  async execute(input: { ownerId: string; businessId: string; operationId: string }): Promise<Operation> {
    const { businesses, operations } = this.deps;
    await requireBusiness(businesses, input.ownerId, input.businessId);
    return loadOperation(operations, input.ownerId, input.businessId, input.operationId);
  }
}

/** UC7: consult, search and filter the operations of a fiscal year, most recent first. */
export class ListOperations {
  constructor(private readonly deps: QueryDeps) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    fiscalYearId: string;
    filter?: OperationFilter;
    page?: PageRequest;
  }): Promise<OperationPage> {
    const { ownerId, businessId } = input;
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, input.fiscalYearId);
    const all = await this.deps.operations.listByFiscalYear(ownerId, businessId, fiscalYear.id);
    return queryOperations(all, input.filter, input.page);
  }
}

/** UC8: the figures of a fiscal year. */
export class GetDashboard {
  constructor(private readonly deps: QueryDeps & { categories: CategoryRepository }) {}

  async execute(input: { ownerId: string; businessId: string; fiscalYearId: string }): Promise<Dashboard> {
    const { ownerId, businessId } = input;
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, input.fiscalYearId);
    const [operations, customs] = await Promise.all([
      this.deps.operations.listByFiscalYear(ownerId, businessId, fiscalYear.id),
      this.deps.categories.listCustom(ownerId, businessId),
    ]);
    return computeDashboard({ fiscalYear, operations, categories: allCategories(customs) });
  }
}
