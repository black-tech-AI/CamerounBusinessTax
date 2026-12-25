import {
  isLocked,
  recordFailedAttempt,
  recordSuccessfulLogin,
  remainingLockMs,
} from "../../../domain/auth/login-attempts";
import { normalizePhoneNumber } from "../../../domain/auth/phone-number";
import { createUser, User } from "../../../domain/auth/user";
import { DomainError } from "../../../domain/shared/errors";
import { AccountControl, LoginContext, LoginHistory, LoginOutcome } from "../../ports/accounts";
import { CredentialRepository, IdentityProvider, Session, UserRepository } from "../../ports/auth";
import { Clock } from "../../ports/system";
import { accountLocked, accountSuspended, invalidCredentials } from "./errors";

export interface LoginResult {
  user: User;
  session: Session;
}

const OUTCOME_BY_CODE: Record<string, LoginOutcome | undefined> = {
  INVALID_CREDENTIALS: "FAILURE",
  ACCOUNT_LOCKED: "LOCKED",
  ACCOUNT_SUSPENDED: "SUSPENDED",
};

/**
 * UC2: signs in with phone number and password.
 *
 * Every attempt is counted *before* the password is checked, inside a transaction, and only
 * a success clears the count. Parallel guesses therefore cannot get past the 5-attempt limit.
 * The password itself is checked by the identity provider (Supabase Auth).
 */
export class Login {
  constructor(
    private readonly deps: {
      identity: IdentityProvider;
      credentials: CredentialRepository;
      users: UserRepository;
      accounts: AccountControl;
      history: LoginHistory;
      clock: Clock;
    },
  ) {}

  /**
   * Every attempt on an existing account leaves a line in its sign-in history (best effort: the history
   * is information for support, it must never stop someone from signing in).
   */
  async execute(input: { phone: string; password: string; context?: LoginContext }): Promise<LoginResult> {
    const phone = normalizePhoneNumber(input.phone);
    const userId = await this.deps.identity.findUserIdByPhone(phone);
    if (userId === null) throw invalidCredentials();
    const context = input.context ?? {};
    try {
      const result = await this.attempt(userId, phone, input.password);
      await this.note(userId, "SUCCESS", context);
      return result;
    } catch (error) {
      const outcome = error instanceof DomainError ? OUTCOME_BY_CODE[error.code] : undefined;
      if (outcome) await this.note(userId, outcome, context);
      throw error;
    }
  }

  private async note(userId: string, outcome: LoginOutcome, context: LoginContext): Promise<void> {
    await this.deps.history.record(userId, outcome, context).catch(() => undefined);
  }

  private async attempt(userId: string, phone: string, password: string): Promise<LoginResult> {
    const { identity, credentials, users, accounts, clock } = this.deps;
    const now = clock.now();

    const counted = await credentials.update(userId, (current) => {
      if (isLocked(current.attempts, now)) throw accountLocked(remainingLockMs(current.attempts, now));
      return { ...current, attempts: recordFailedAttempt(current.attempts, now) };
    });
    if (counted === null) throw invalidCredentials();

    const session = typeof password === "string" ? await identity.signIn(phone, password) : null;
    if (session === null) {
      if (isLocked(counted.attempts, now)) throw accountLocked(remainingLockMs(counted.attempts, now));
      throw invalidCredentials();
    }

    await credentials.update(userId, (current) => ({ ...current, attempts: recordSuccessfulLogin() }));

    // The password is right, but an administrator suspended the account: no session is handed out.
    if ((await accounts.suspension(userId)) !== null) {
      await identity.revokeSessions(userId);
      throw accountSuspended();
    }

    // A profile can be missing if a registration was interrupted: it is rebuilt here.
    let user = await users.find(userId);
    if (user === null) {
      user = createUser({ id: userId, phone, now });
      await users.save(user);
    }

    return { user, session };
  }
}
