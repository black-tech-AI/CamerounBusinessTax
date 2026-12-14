import { validationError } from "./errors";

/** Lower-case, accent-free, single-spaced text used for comparisons and searches. */
export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** A mandatory text field, trimmed, with a maximum length. */
export function requiredText(value: unknown, field: string, maxLength: number): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length === 0) {
    throw validationError("REQUIRED_FIELD", "Ce champ est obligatoire", { field });
  }
  if (text.length > maxLength) {
    throw validationError("FIELD_TOO_LONG", `Ce champ ne doit pas dépasser ${maxLength} caractères`, { field });
  }
  return text;
}

/** An optional text field: missing, null or blank becomes null. */
export function optionalText(value: unknown, field: string, maxLength: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw validationError("INVALID_TEXT", "Ce champ doit être un texte", { field });
  }
  const text = value.trim();
  if (text.length === 0) return null;
  if (text.length > maxLength) {
    throw validationError("FIELD_TOO_LONG", `Ce champ ne doit pas dépasser ${maxLength} caractères`, { field });
  }
  return text;
}
