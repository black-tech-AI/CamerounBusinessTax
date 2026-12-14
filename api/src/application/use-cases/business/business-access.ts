import { Business, businessNameKey } from "../../../domain/business/business";
import { conflictError, notFoundError } from "../../../domain/shared/errors";
import { BusinessRepository } from "../../ports/business";

/** Loads a business of this owner. Another owner's business looks exactly like a missing one. */
export async function requireBusiness(
  businesses: BusinessRepository,
  ownerId: string,
  businessId: string,
): Promise<Business> {
  const business = await businesses.find(ownerId, businessId);
  if (business === null) {
    throw notFoundError("BUSINESS_NOT_FOUND", "Cette entreprise n'existe pas", { field: "businessId" });
  }
  return business;
}

/** UC15-A2: two businesses of one account cannot share a name. */
export function assertNameAvailable(existing: readonly Business[], name: string, ownId?: string): void {
  const key = businessNameKey(name);
  if (existing.some((business) => business.id !== ownId && businessNameKey(business.name) === key)) {
    throw conflictError("BUSINESS_NAME_TAKEN", "Une de vos entreprises porte déjà ce nom", { field: "name" });
  }
}
