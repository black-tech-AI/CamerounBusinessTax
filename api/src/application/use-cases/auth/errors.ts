import { forbiddenError, lockedError, unauthenticatedError } from "../../../domain/shared/errors";

/** Same answer for an unknown number and a wrong password, so numbers cannot be probed. */
export const invalidCredentials = () =>
  unauthenticatedError("INVALID_CREDENTIALS", "Mot de passe incorrect, réessayez");

export function accountLocked(remainingMs: number) {
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  return lockedError(
    "ACCOUNT_LOCKED",
    `Trop de tentatives. Réessayez dans ${minutes} minute${minutes > 1 ? "s" : ""}`,
    { retryAfterSeconds: Math.ceil(remainingMs / 1000) },
  );
}

/** Persistent decision of an administrator; the reason stays internal. */
export const accountSuspended = () =>
  forbiddenError("ACCOUNT_SUSPENDED", "Ce compte est suspendu. Contactez le support de l'application");
