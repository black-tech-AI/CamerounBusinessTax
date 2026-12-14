import { Business } from "../../domain/business/business";
import { FiscalYear } from "../../domain/business/fiscal-year";

/** Every repository is scoped by owner: one account can never reach another account's data. */
export interface BusinessRepository {
  list(ownerId: string): Promise<Business[]>;
  find(ownerId: string, businessId: string): Promise<Business | null>;
  save(business: Business): Promise<void>;
}

export interface FiscalYearRepository {
  list(ownerId: string, businessId: string): Promise<FiscalYear[]>;
  find(ownerId: string, businessId: string, fiscalYearId: string): Promise<FiscalYear | null>;
  save(ownerId: string, fiscalYear: FiscalYear): Promise<void>;
}
