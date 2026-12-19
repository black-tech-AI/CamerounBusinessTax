import { FiscalYear, FiscalYearStatus, onOperationChanged } from "../../../domain/business/fiscal-year";
import { notFoundError } from "../../../domain/shared/errors";
import { customerNameKey, createCustomer, withPhone } from "../../../domain/operations/customer";
import { Operation, OperationInput } from "../../../domain/operations/operation";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { CustomerRepository, OperationRepository } from "../../ports/operations";
import { Clock, IdGenerator } from "../../ports/system";
import { requireBusiness } from "../business/business-access";

export interface OperationResult {
  operation: Operation;
  /** Status of the fiscal year after this change (it goes back to IN_PREPARATION). */
  fiscalYearStatus: FiscalYearStatus;
}

export async function loadFiscalYear(
  deps: { businesses: BusinessRepository; fiscalYears: FiscalYearRepository },
  ownerId: string,
  businessId: string,
  fiscalYearId: string,
): Promise<FiscalYear> {
  await requireBusiness(deps.businesses, ownerId, businessId);
  const fiscalYear = await deps.fiscalYears.find(ownerId, businessId, fiscalYearId);
  if (fiscalYear === null) {
    throw notFoundError("FISCAL_YEAR_NOT_FOUND", "Cet exercice n'existe pas", { field: "fiscalYearId" });
  }
  return fiscalYear;
}

export async function loadOperation(
  operations: OperationRepository,
  ownerId: string,
  businessId: string,
  operationId: string,
): Promise<Operation> {
  const operation = await operations.find(ownerId, businessId, operationId);
  if (operation === null) {
    throw notFoundError("OPERATION_NOT_FOUND", "Cette opération n'existe pas", { field: "operationId" });
  }
  return operation;
}

/** A change to an operation sends its fiscal year back to preparation: the checks must be redone. */
export async function markFiscalYearChanged(
  fiscalYears: FiscalYearRepository,
  ownerId: string,
  fiscalYear: FiscalYear,
  now: number,
): Promise<FiscalYear> {
  const next = onOperationChanged(fiscalYear, now);
  if (next !== fiscalYear) await fiscalYears.save(ownerId, next);
  return next;
}

/** Finds the customer of a sale by name (or creates it) so repeat customers share one record. */
export async function resolveCustomerId(
  deps: { customers: CustomerRepository; ids: IdGenerator; clock: Clock },
  ownerId: string,
  businessId: string,
  input: OperationInput,
): Promise<string | null> {
  if (input.type !== "SALE" || !input.customerName?.trim()) return null;

  const now = deps.clock.now();
  const key = customerNameKey(input.customerName);
  const known = (await deps.customers.list(ownerId, businessId)).find((c) => customerNameKey(c.name) === key);

  if (known) {
    const completed = withPhone(known, input.customerPhone, now);
    if (completed !== known) await deps.customers.save(ownerId, completed);
    return known.id;
  }

  const customer = createCustomer({
    id: deps.ids.next(),
    businessId,
    name: input.customerName,
    phone: input.customerPhone,
    now,
  });
  await deps.customers.save(ownerId, customer);
  return customer.id;
}
