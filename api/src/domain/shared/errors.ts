/**
 * Business errors. The interface layer maps `kind` to a transport error code,
 * and the mobile app can rely on the stable `code` to pick its own message.
 * `message` is a French, user-facing sentence.
 */
export type DomainErrorKind =
  "validation" | "not_found" | "conflict" | "forbidden" | "unauthenticated" | "locked" | "precondition" | "unavailable";

export class DomainError extends Error {
  constructor(
    readonly kind: DomainErrorKind,
    readonly code: string,
    message: string,
    readonly details: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
    this.name = "DomainError";
  }
}

type Details = Readonly<Record<string, unknown>>;

export const validationError = (code: string, message: string, details: Details = {}) =>
  new DomainError("validation", code, message, details);

export const notFoundError = (code: string, message: string, details: Details = {}) =>
  new DomainError("not_found", code, message, details);

export const conflictError = (code: string, message: string, details: Details = {}) =>
  new DomainError("conflict", code, message, details);

export const forbiddenError = (code: string, message: string, details: Details = {}) =>
  new DomainError("forbidden", code, message, details);

export const unauthenticatedError = (code: string, message: string, details: Details = {}) =>
  new DomainError("unauthenticated", code, message, details);

export const lockedError = (code: string, message: string, details: Details = {}) =>
  new DomainError("locked", code, message, details);

export const preconditionError = (code: string, message: string, details: Details = {}) =>
  new DomainError("precondition", code, message, details);

/** An outside service this operation depends on does not answer (mapped to 502). */
export const unavailableError = (code: string, message: string, details: Details = {}) =>
  new DomainError("unavailable", code, message, details);
