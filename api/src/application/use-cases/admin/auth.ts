import {
  Admin,
  AdminSession,
  AdminSummary,
  SESSION_MAX_AGE_MS,
  SESSION_PENDING_TTL_MS,
  SESSION_TOUCH_INTERVAL_MS,
  assertValidAdminPassword,
  isSessionAlive,
  normalizeEmail,
  summarize,
} from "../../../domain/admin/admin";
import {
  isLocked,
  recordFailedAttempt,
  recordSuccessfulLogin,
  remainingLockMs,
} from "../../../domain/auth/login-attempts";
import {
  DomainError,
  forbiddenError,
  lockedError,
  preconditionError,
  unauthenticatedError,
  validationError,
} from "../../../domain/shared/errors";
import {
  AdminIdentity,
  AdminRepository,
  AdminSessionRepository,
  AuditLog,
  SecretBox,
  SessionTokens,
  TotpService,
} from "../../ports/admin";
import { Clock } from "../../ports/system";

const invalidCredentials = () =>
  unauthenticatedError("ADMIN_INVALID_CREDENTIALS", "Adresse e-mail ou mot de passe incorrect");
const invalidCode = () => unauthenticatedError("INVALID_TOTP_CODE", "Code de vérification incorrect");
const sessionRequired = () => unauthenticatedError("ADMIN_AUTH_REQUIRED", "Connectez-vous pour continuer");
const accountLocked = (ms: number) =>
  lockedError("ADMIN_LOCKED", "Trop de tentatives : compte verrouillé temporairement", {
    retryAfterSeconds: Math.ceil(ms / 1000),
  });

interface Deps {
  admins: AdminRepository;
  sessions: AdminSessionRepository;
  audit: AuditLog;
  tokens: SessionTokens;
  clock: Clock;
}

export type LoginStage = "TOTP_REQUIRED" | "TOTP_ENROLMENT_REQUIRED";

/**
 * Step 1 of the back-office sign-in: e-mail + password. It never gives access by itself: it only
 * opens a short-lived PENDING_2FA session that can do nothing but enrol / give the second factor.
 * Attempts are counted BEFORE the password is checked and cleared only after the full sign-in,
 * so a stolen password does not give unlimited tries at the code.
 */
export class AdminLogin {
  constructor(private readonly deps: Deps & { identity: AdminIdentity }) {}

  async execute(input: { email: unknown; password: unknown; ip?: string }) {
    const { admins, sessions, audit, tokens, clock, identity } = this.deps;
    const now = clock.now();
    const email = normalizeEmail(input.email);
    const admin = email === null ? null : await admins.findByEmail(email);
    const record = (outcome: "SUCCESS" | "FAILURE", reason?: string) =>
      audit.record({
        adminId: admin?.id ?? null,
        adminEmail: email,
        action: "ADMIN_LOGIN_PASSWORD",
        outcome,
        ip: input.ip,
        details: reason ? { reason } : undefined,
      });

    if (email === null || admin === null || admin.status !== "ACTIVE") {
      await record("FAILURE", "unknown_or_disabled");
      throw invalidCredentials();
    }

    let counted: Admin | null;
    try {
      counted = await admins.update(admin.id, (current) => {
        if (isLocked(current.attempts, now)) throw accountLocked(remainingLockMs(current.attempts, now));
        return { ...current, attempts: recordFailedAttempt(current.attempts, now) };
      });
    } catch (error) {
      if (error instanceof DomainError) await record("FAILURE", "locked");
      throw error;
    }
    if (counted === null) throw invalidCredentials();

    const valid = typeof input.password === "string" && (await identity.verifyPassword(email, input.password));
    if (!valid) {
      await record("FAILURE", "wrong_password");
      if (isLocked(counted.attempts, now)) throw accountLocked(remainingLockMs(counted.attempts, now));
      throw invalidCredentials();
    }

    const token = tokens.generate();
    await sessions.create(
      {
        tokenHash: tokens.hash(token),
        adminId: admin.id,
        state: "PENDING_2FA",
        createdAt: now,
        lastSeenAt: now,
        expiresAt: now + SESSION_PENDING_TTL_MS,
      },
      input.ip ?? null,
    );
    await record("SUCCESS");
    const stage: LoginStage = admin.totpConfirmed ? "TOTP_REQUIRED" : "TOTP_ENROLMENT_REQUIRED";
    return { stage, pendingToken: token, expiresInSeconds: SESSION_PENDING_TTL_MS / 1000 };
  }
}

/** Reads a session of the expected state, or fails with ADMIN_AUTH_REQUIRED. */
async function requireSession(deps: Deps, token: string, state: AdminSession["state"]) {
  const { sessions, admins, tokens, clock } = deps;
  const hash = tokens.hash(token);
  const session = await sessions.find(hash);
  const now = clock.now();
  if (session === null || session.state !== state || !isSessionAlive(session, now)) throw sessionRequired();
  const admin = await admins.find(session.adminId);
  if (admin === null || admin.status !== "ACTIVE") throw sessionRequired();
  return { session, admin, hash, now };
}

/** Step 2a (first sign-in only): creates the TOTP secret to scan; confirmed by the first valid code. */
export class AdminEnrolTotp {
  constructor(private readonly deps: Deps & { totp: TotpService; box: SecretBox }) {}

  async execute(input: { pendingToken: string }) {
    const { admin } = await requireSession(this.deps, input.pendingToken, "PENDING_2FA");
    if (admin.totpConfirmed) {
      throw forbiddenError("TOTP_ALREADY_ENROLLED", "Le second facteur est déjà configuré");
    }
    const secret = this.deps.totp.newSecret();
    await this.deps.admins.update(admin.id, (current) => ({
      ...current,
      totpSecretSealed: this.deps.box.seal(secret),
    }));
    return { secret, otpauthUri: this.deps.totp.uri(admin.email, secret) };
  }
}

/** Step 2b: checks the 6-digit code and opens the real session. */
export class AdminVerifyTotp {
  constructor(private readonly deps: Deps & { totp: TotpService; box: SecretBox }) {}

  async execute(input: { pendingToken: string; code: unknown; ip?: string }) {
    const { admins, sessions, audit, tokens, totp, box } = this.deps;
    const { admin, hash, now } = await requireSession(this.deps, input.pendingToken, "PENDING_2FA");
    if (admin.totpSecretSealed === null) {
      throw preconditionError("TOTP_NOT_ENROLLED", "Configurez d'abord le second facteur");
    }
    const record = (outcome: "SUCCESS" | "FAILURE", reason?: string) =>
      audit.record({
        adminId: admin.id,
        adminEmail: admin.email,
        action: "ADMIN_LOGIN_TOTP",
        outcome,
        ip: input.ip,
        details: reason ? { reason } : undefined,
      });

    let counted: Admin | null;
    try {
      counted = await admins.update(admin.id, (current) => {
        if (isLocked(current.attempts, now)) throw accountLocked(remainingLockMs(current.attempts, now));
        return { ...current, attempts: recordFailedAttempt(current.attempts, now) };
      });
    } catch (error) {
      if (error instanceof DomainError) await record("FAILURE", "locked");
      throw error;
    }
    if (counted === null) throw sessionRequired();

    const code = typeof input.code === "string" ? input.code.replace(/\s/g, "") : "";
    const step = /^\d{6}$/.test(code) ? totp.verify(box.open(admin.totpSecretSealed), code, now) : null;
    if (step === null || step <= admin.lastTotpStep) {
      await record("FAILURE", step === null ? "wrong_code" : "code_reused");
      if (isLocked(counted.attempts, now)) throw accountLocked(remainingLockMs(counted.attempts, now));
      throw invalidCode();
    }

    await admins.update(admin.id, (current) => ({
      ...current,
      totpConfirmed: true,
      lastTotpStep: Math.max(current.lastTotpStep, step),
      attempts: recordSuccessfulLogin(),
    }));
    await sessions.delete(hash);
    const token = tokens.generate();
    const expiresAt = now + SESSION_MAX_AGE_MS;
    await sessions.create(
      { tokenHash: tokens.hash(token), adminId: admin.id, state: "ACTIVE", createdAt: now, lastSeenAt: now, expiresAt },
      input.ip ?? null,
    );
    await record("SUCCESS", admin.totpConfirmed ? undefined : "totp_enrolled");
    return { sessionToken: token, expiresAt, admin: summarize(admin) };
  }
}

/** Identifies the administrator behind an ACTIVE session token (used by the middleware). */
export class AuthenticateAdmin {
  constructor(private readonly deps: Deps) {}

  async execute(token: string): Promise<{ admin: Admin; tokenHash: string }> {
    const { session, admin, hash, now } = await requireSession(this.deps, token, "ACTIVE");
    if (now - session.lastSeenAt >= SESSION_TOUCH_INTERVAL_MS) await this.deps.sessions.touch(hash, now);
    return { admin, tokenHash: hash };
  }
}

export class AdminLogout {
  constructor(private readonly deps: Deps) {}

  async execute(input: { tokenHash: string; admin: Admin; ip?: string }): Promise<void> {
    await this.deps.sessions.delete(input.tokenHash);
    await this.deps.audit.record({
      adminId: input.admin.id,
      adminEmail: input.admin.email,
      action: "ADMIN_LOGOUT",
      outcome: "SUCCESS",
      ip: input.ip,
    });
  }
}

export class AdminChangePassword {
  constructor(private readonly deps: Deps & { identity: AdminIdentity }) {}

  async execute(input: { admin: Admin; tokenHash: string; currentPassword: unknown; newPassword: unknown }) {
    const { admins, sessions, identity, clock } = this.deps;
    const now = clock.now();
    const newPassword = assertValidAdminPassword(input.newPassword);
    if (typeof input.currentPassword !== "string") throw validationError("INVALID_INPUT", "Mot de passe actuel requis");
    if (newPassword === input.currentPassword) {
      throw validationError("PASSWORD_UNCHANGED", "Le nouveau mot de passe doit être différent", {
        field: "newPassword",
      });
    }

    const counted = await admins.update(input.admin.id, (current) => {
      if (isLocked(current.attempts, now)) throw accountLocked(remainingLockMs(current.attempts, now));
      return { ...current, attempts: recordFailedAttempt(current.attempts, now) };
    });
    if (counted === null) throw sessionRequired();
    if (!(await identity.verifyPassword(input.admin.email, input.currentPassword))) {
      throw unauthenticatedError("ADMIN_INVALID_CREDENTIALS", "Mot de passe actuel incorrect");
    }
    await identity.setPassword(input.admin.id, newPassword);
    await admins.update(input.admin.id, (current) => ({ ...current, attempts: recordSuccessfulLogin() }));
    await sessions.deleteAllOf(input.admin.id, input.tokenHash);
  }
}

export type { AdminSummary };
