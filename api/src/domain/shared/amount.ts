import { validationError } from "./errors";

/** Amounts are whole FCFA (XAF has no decimals). */
export const MAX_AMOUNT_XAF = 1_000_000_000_000;
export const MAX_QUANTITY = 1_000_000;

const isWholeNumber = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);

/** A strictly positive amount in FCFA. */
export function assertAmount(value: unknown, field: string): number {
  if (!isWholeNumber(value) || value <= 0 || value > MAX_AMOUNT_XAF) {
    throw validationError("INVALID_AMOUNT", "Le montant doit être un nombre entier de FCFA supérieur à 0", { field });
  }
  return value;
}

/** An amount in FCFA that may be zero. */
export function assertNonNegativeAmount(value: unknown, field: string): number {
  if (!isWholeNumber(value) || value < 0 || value > MAX_AMOUNT_XAF) {
    throw validationError("INVALID_AMOUNT", "Le montant doit être un nombre entier de FCFA, zéro ou plus", { field });
  }
  return value;
}

export function assertQuantity(value: unknown, field: string): number {
  if (!isWholeNumber(value) || value <= 0 || value > MAX_QUANTITY) {
    throw validationError("INVALID_QUANTITY", "La quantité doit être un nombre entier supérieur à 0", { field });
  }
  return value;
}
