import { validationError } from "../shared/errors";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** 8 to 128 characters, with at least one letter and one digit. */
export function assertValidPassword(password: unknown, field = "password"): string {
  const isValid =
    typeof password === "string" &&
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH &&
    /\p{L}/u.test(password) &&
    /\d/.test(password);

  if (!isValid) {
    throw validationError(
      "WEAK_PASSWORD",
      `Le mot de passe doit contenir entre ${PASSWORD_MIN_LENGTH} et ${PASSWORD_MAX_LENGTH} caractères, avec au moins une lettre et un chiffre`,
      { field },
    );
  }
  return password;
}
