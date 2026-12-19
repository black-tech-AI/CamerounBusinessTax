import { validationError } from "../shared/errors";
import { normalizeText, optionalText, requiredText } from "../shared/text";

export interface Customer {
  readonly id: string;
  readonly businessId: string;
  readonly name: string;
  readonly phone: string | null;
  readonly createdAt: number;
  readonly modifiedAt: number;
}

/** Customers are matched by name, ignoring case, accents and extra spaces. */
export const customerNameKey = (name: string): string => normalizeText(name);

function parseCustomerPhone(value: unknown): string | null {
  const text = optionalText(value, "customerPhone", 20);
  if (text === null) return null;
  if (!/^\+?[0-9][0-9 .-]{5,18}$/.test(text)) {
    throw validationError("INVALID_PHONE", "Ce numéro ne semble pas correct", { field: "customerPhone" });
  }
  return text;
}

export function createCustomer(params: {
  id: string;
  businessId: string;
  name: string;
  phone?: string | null;
  now: number;
}): Customer {
  return {
    id: params.id,
    businessId: params.businessId,
    name: requiredText(params.name, "customerName", 120),
    phone: parseCustomerPhone(params.phone),
    createdAt: params.now,
    modifiedAt: params.now,
  };
}

/** Fills in a missing phone number; an existing one is never overwritten by a blank. */
export function withPhone(customer: Customer, phone: string | null | undefined, now: number): Customer {
  const parsed = parseCustomerPhone(phone);
  if (parsed === null || parsed === customer.phone) return customer;
  return { ...customer, phone: parsed, modifiedAt: now };
}
