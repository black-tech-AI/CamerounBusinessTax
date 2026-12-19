import {
  isLocked,
  recordFailedAttempt,
  recordSuccessfulLogin,
  remainingLockMs,
} from "../../../domain/auth/login-attempts";
import { normalizePhoneNumber } from "../../../domain/auth/phone-number";
import { createUser, User } from "../../../domain/auth/user";
import { CredentialRepository, IdentityProvider, Session, UserRepository } from "../../ports/auth";
import { Clock } from "../../ports/system";
import { accountLocked, invalidCredentials } from "./errors";

export interface LoginResult {
  user: User;
  session: Session;
}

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
      clock: Clock;
    },
  ) {}

  async execute(input: { phone: string; password: string }): Promise<LoginResult> {
    const { identity, credentials, users, clock } = this.deps;
    const phone = normalizePhoneNumber(input.phone);
    const now = clock.now();

    const userId = await identity.findUserIdByPhone(phone);
    if (userId === null) throw invalidCredentials();

    const counted = await credentials.update(userId, (current) => {
      if (isLocked(current.attempts, now)) throw accountLocked(remainingLockMs(current.attempts, now));
      return { ...current, attempts: recordFailedAttempt(current.attempts, now) };
    });
    if (counted === null) throw invalidCredentials();

    const session = typeof input.password === "string" ? await identity.signIn(phone, input.password) : null;
    if (session === null) {
      if (isLocked(counted.attempts, now)) throw accountLocked(remainingLockMs(counted.attempts, now));
      throw invalidCredentials();
    }

    await credentials.update(userId, (current) => ({ ...current, attempts: recordSuccessfulLogin() }));

    // A profile can be missing if a registration was interrupted: it is rebuilt here.
    let user = await users.find(userId);
    if (user === null) {
      user = createUser({ id: userId, phone, now });
      await users.save(user);
    }

    return { user, session };
  }
}
