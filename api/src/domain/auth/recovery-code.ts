import { validationError } from "../shared/errors";

/** 32 symbols without the look-alikes I, O, 0 and 1: easy to copy by hand from a screenshot or paper. */
export const RECOVERY_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const RECOVERY_CODE_LENGTH = 12;

/** Removes spaces and dashes and upper-cases, so the person can type the code the way it was shown. */
export function normalizeRecoveryCode(raw: unknown, field = "recoveryCode"): string {
  const code = typeof raw === "string" ? raw.replace(/[\s-]/g, "").toUpperCase() : "";
  const wellFormed =
    code.length === RECOVERY_CODE_LENGTH && [...code].every((char) => RECOVERY_CODE_ALPHABET.includes(char));
  if (!wellFormed) {
    throw validationError("INVALID_RECOVERY_CODE", "Le code de récupération n'est pas valide", { field });
  }
  return code;
}

/** `ABCD-EFGH-JKLM`, the form shown to the person. */
export const formatRecoveryCode = (code: string): string => code.match(/.{1,4}/g)?.join("-") ?? code;
