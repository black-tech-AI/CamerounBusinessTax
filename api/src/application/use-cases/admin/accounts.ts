import { accountStatus } from "../../../domain/admin/account";
import { lockManually, unlockAttempts } from "../../../domain/auth/login-attempts";
import { conflictError, notFoundError } from "../../../domain/shared/errors";
import { AccountControl, LoginHistory } from "../../ports/accounts";
import { AdminDirectory } from "../../ports/admin-directory";
import { CredentialRepository, IdentityProvider } from "../../ports/auth";
import { Clock } from "../../ports/system";

/**
 * Back-office actions on an entrepreneur's account (DECISIONS D55). The administrator and the reason are
 * recorded in the audit log by the interface layer; nothing here touches the entrepreneur's business data.
 */
type Deps = { credentials: CredentialRepository; accounts: AccountControl; identity: IdentityProvider; clock: Clock };

const userNotFound = () => notFoundError("USER_NOT_FOUND", "Ce compte n'existe pas");

async function result({ credentials, accounts, clock }: Deps, userId: string) {
  const credential = await credentials.find(userId);
  if (credential === null) throw userNotFound();
  const suspension = await accounts.suspension(userId);
  const now = clock.now();
  const status = accountStatus({
    suspendedAt: suspension?.at ?? null,
    lockedUntil: credential.attempts.lockedUntil,
    now,
  });
  return { userId, status, lockedUntil: status === "LOCKED" ? credential.attempts.lockedUntil : null };
}

/** Ending the sessions makes the person sign in again. Best effort: the checks do not depend on it. */
async function endSessions(deps: Deps, userId: string): Promise<boolean> {
  try {
    await deps.identity.revokeSessions(userId);
    return true;
  } catch {
    return false;
  }
}

/** Immediate lock (24 h, or until unlocked) and end of the sessions. */
export class AdminLockUser {
  constructor(private readonly deps: Deps) {}

  async execute(input: { userId: string }) {
    const now = this.deps.clock.now();
    const updated = await this.deps.credentials.update(input.userId, (current) => ({
      ...current,
      attempts: lockManually(current.attempts, now),
    }));
    if (updated === null) throw userNotFound();
    const sessionsEnded = await endSessions(this.deps, input.userId);
    return { ...(await result(this.deps, input.userId)), sessionsEnded };
  }
}

/** Clears the lock and the failure count. Harmless on an account that is not locked. */
export class AdminUnlockUser {
  constructor(private readonly deps: Deps) {}

  async execute(input: { userId: string }) {
    const updated = await this.deps.credentials.update(input.userId, (current) => ({
      ...current,
      attempts: unlockAttempts(),
    }));
    if (updated === null) throw userNotFound();
    return result(this.deps, input.userId);
  }
}

/** Persistent block of sign-in and of every API call, until reactivation. Nothing is deleted. */
export class AdminSuspendUser {
  constructor(private readonly deps: Deps) {}

  async execute(input: { userId: string; adminId: string; reason: string }) {
    const outcome = await this.deps.accounts.suspend(input.userId, {
      at: this.deps.clock.now(),
      by: input.adminId,
      reason: input.reason,
    });
    if (outcome === "NOT_FOUND") throw userNotFound();
    if (outcome === "ALREADY_SUSPENDED") {
      throw conflictError("ACCOUNT_ALREADY_SUSPENDED", "Ce compte est déjà suspendu");
    }
    const sessionsEnded = await endSessions(this.deps, input.userId);
    return { ...(await result(this.deps, input.userId)), sessionsEnded };
  }
}

export class AdminReactivateUser {
  constructor(private readonly deps: Deps) {}

  async execute(input: { userId: string }) {
    const outcome = await this.deps.accounts.reactivate(input.userId);
    if (outcome === "NOT_FOUND") throw userNotFound();
    if (outcome === "NOT_SUSPENDED") throw conflictError("ACCOUNT_NOT_SUSPENDED", "Ce compte n'est pas suspendu");
    return result(this.deps, input.userId);
  }
}

/** The last sign-in attempts of an account, for support. */
export class AdminLoginHistory {
  constructor(private readonly deps: { directory: AdminDirectory; history: LoginHistory }) {}

  async execute(input: { userId: string }) {
    if ((await this.deps.directory.findUser(input.userId)) === null) throw userNotFound();
    return { items: await this.deps.history.recent(input.userId, 20) };
  }
}
