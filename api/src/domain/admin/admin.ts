import { LoginAttemptState } from "../auth/login-attempts";
import { forbiddenError, validationError } from "../shared/errors";

export const ADMIN_ROLES = ["super_admin", "support", "fiscaliste"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];
export const isAdminRole = (value: unknown): value is AdminRole => ADMIN_ROLES.some((role) => role === value);
export type AdminStatus = "ACTIVE" | "DISABLED";

/** A back-office account. Not an entrepreneur: it never owns accounting data (DECISIONS D45). */
export interface Admin {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: AdminRole;
  readonly status: AdminStatus;
  /** Sealed (encrypted) TOTP secret, or null before enrolment. */
  readonly totpSecretSealed: string | null;
  readonly totpConfirmed: boolean;
  /** Last accepted 30-second TOTP step: a code can be used only once. */
  readonly lastTotpStep: number;
  /** Failed password / second-factor attempts since the last full sign-in. */
  readonly attempts: LoginAttemptState;
}

/** What may be returned to the portal: never the secret, never the counters. */
export interface AdminSummary {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: AdminRole;
}

export const summarize = (admin: Admin): AdminSummary => ({
  id: admin.id,
  email: admin.email,
  displayName: admin.displayName,
  role: admin.role,
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lower-cases and validates an e-mail address; returns null when it is not one. */
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

export const ADMIN_PASSWORD_MIN_LENGTH = 12;

/** Administrators get a stricter rule than entrepreneurs: 12 to 128 characters, a letter and a digit. */
export function assertValidAdminPassword(password: unknown, field = "newPassword"): string {
  const isValid =
    typeof password === "string" &&
    password.length >= ADMIN_PASSWORD_MIN_LENGTH &&
    password.length <= 128 &&
    /\p{L}/u.test(password) &&
    /\d/.test(password);
  if (!isValid) {
    throw validationError(
      "WEAK_ADMIN_PASSWORD",
      `Le mot de passe doit contenir entre ${ADMIN_PASSWORD_MIN_LENGTH} et 128 caractères, avec au moins une lettre et un chiffre`,
      { field },
    );
  }
  return password;
}

/** Throws unless the administrator holds one of the allowed roles. */
export function assertRole(admin: Admin, allowed: readonly AdminRole[]): void {
  if (!allowed.includes(admin.role)) {
    throw forbiddenError("ADMIN_FORBIDDEN", "Votre rôle ne permet pas cette action");
  }
}

export const SESSION_PENDING_TTL_MS = 10 * 60 * 1000;
export const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;
export const SESSION_TOUCH_INTERVAL_MS = 60 * 1000;

export type AdminSessionState = "PENDING_2FA" | "ACTIVE";

export interface AdminSession {
  readonly tokenHash: string;
  readonly adminId: string;
  readonly state: AdminSessionState;
  readonly createdAt: number;
  readonly lastSeenAt: number;
  readonly expiresAt: number;
}

/** A session lives until its absolute expiry and, once active, while it is used at least every 30 minutes. */
export function isSessionAlive(session: AdminSession, now: number): boolean {
  if (now >= session.expiresAt) return false;
  return session.state === "PENDING_2FA" || now - session.lastSeenAt < SESSION_IDLE_TIMEOUT_MS;
}

export interface AuditEntry {
  readonly adminId: string | null;
  readonly adminEmail: string | null;
  readonly action: string;
  readonly outcome: "SUCCESS" | "FAILURE";
  readonly statusCode?: number;
  readonly targetType?: string;
  readonly targetId?: string;
  readonly ip?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface AuditRecord extends AuditEntry {
  readonly id: number;
  readonly at: number;
}
