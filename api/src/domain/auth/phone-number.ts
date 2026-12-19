import { validationError } from "../shared/errors";

const COUNTRY_CODE = "237";

/**
 * Normalizes a Cameroonian mobile number to E.164 (`+2376XXXXXXXX`).
 * Accepted: `6XXXXXXXX`, `2376XXXXXXXX`, `+2376XXXXXXXX`, `002376XXXXXXXX`,
 * with spaces, dots, dashes or parentheses.
 */
export function normalizePhoneNumber(raw: unknown): string {
  if (typeof raw !== "string") throw invalidPhone();

  let digits = raw.replace(/[\s.\-()]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);

  if (!/^\d+$/.test(digits)) throw invalidPhone();

  const local = digits.length === 12 && digits.startsWith(COUNTRY_CODE) ? digits.slice(3) : digits;
  if (!/^6\d{8}$/.test(local)) throw invalidPhone();

  return `+${COUNTRY_CODE}${local}`;
}

const invalidPhone = () => validationError("INVALID_PHONE", "Ce numéro ne semble pas correct", { field: "phone" });
