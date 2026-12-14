import { validationError } from "../shared/errors";
import { normalizeText } from "../shared/text";
import { Operation, OperationStatus, OperationType } from "./operation";
import { PaymentMethod } from "./payment-method";

export interface OperationFilter {
  type?: OperationType;
  status?: OperationStatus;
  categoryCode?: string;
  paymentMethod?: PaymentMethod;
  /** Inclusive bounds, `YYYY-MM-DD`. */
  dateFrom?: string;
  dateTo?: string;
  minAmount?: number;
  maxAmount?: number;
  hasReceipt?: boolean;
  /** Free text searched in product, customer, supplier, label and description. */
  query?: string;
}

export interface PageRequest {
  limit?: number;
  offset?: number;
}

export interface OperationPage {
  readonly items: readonly Operation[];
  readonly total: number;
  /** Offset of the next page, or null when this is the last one. */
  readonly nextOffset: number | null;
}

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

export function searchableText(operation: Operation): string {
  const parts: (string | null)[] = [];
  switch (operation.type) {
    case "SALE":
      parts.push(operation.product, operation.customerName);
      break;
    case "PURCHASE":
      parts.push(operation.supplier, operation.description);
      break;
    case "EXPENSE":
      parts.push(operation.label);
      break;
  }
  return normalizeText(parts.filter((part): part is string => part !== null).join(" "));
}

function matches(operation: Operation, filter: OperationFilter, query: string): boolean {
  return (
    (filter.type === undefined || operation.type === filter.type) &&
    (filter.status === undefined || operation.status === filter.status) &&
    (filter.categoryCode === undefined || operation.categoryCode === filter.categoryCode) &&
    (filter.paymentMethod === undefined || operation.paymentMethod === filter.paymentMethod) &&
    (filter.dateFrom === undefined || operation.date >= filter.dateFrom) &&
    (filter.dateTo === undefined || operation.date <= filter.dateTo) &&
    (filter.minAmount === undefined || operation.amount >= filter.minAmount) &&
    (filter.maxAmount === undefined || operation.amount <= filter.maxAmount) &&
    (filter.hasReceipt === undefined || operation.receipts.length > 0 === filter.hasReceipt) &&
    (query === "" || searchableText(operation).includes(query))
  );
}

/** Most recent first: by date, then by creation time, then by id for a stable order. */
const byNewest = (a: Operation, b: Operation): number =>
  b.date.localeCompare(a.date) || b.createdAt - a.createdAt || a.id.localeCompare(b.id);

export function queryOperations(
  operations: readonly Operation[],
  filter: OperationFilter = {},
  page: PageRequest = {},
): OperationPage {
  const limit = page.limit ?? DEFAULT_PAGE_SIZE;
  const offset = page.offset ?? 0;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE || !Number.isInteger(offset) || offset < 0) {
    throw validationError("INVALID_PAGE", `La page demandée n'est pas valide (limite de 1 à ${MAX_PAGE_SIZE})`);
  }

  const query = filter.query ? normalizeText(filter.query) : "";
  const found = operations.filter((operation) => matches(operation, filter, query)).sort(byNewest);
  const items = found.slice(offset, offset + limit);
  const next = offset + limit;

  return { items, total: found.length, nextOffset: next < found.length ? next : null };
}
