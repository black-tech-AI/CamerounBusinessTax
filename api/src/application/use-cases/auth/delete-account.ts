import { isLocked, recordFailedAttempt, remainingLockMs } from "../../../domain/auth/login-attempts";
import { CredentialRepository, IdentityProvider, UserRepository } from "../../ports/auth";
import { ExportStorage, ReceiptStorage } from "../../ports/operations";
import { Clock } from "../../ports/system";
import { accountLocked, invalidCredentials } from "./errors";

/**
 * Deletes the account and everything in it (Google Play requires this to be possible from the app).
 * The password is asked again and counted like a login attempt. Files go first; deleting the
 * identity then removes the profile, businesses, years, operations, alerts and DSF (cascade).
 */
export class DeleteAccount {
  constructor(
    private readonly deps: {
      identity: IdentityProvider;
      credentials: CredentialRepository;
      users: UserRepository;
      receipts: ReceiptStorage;
      exports: ExportStorage;
      clock: Clock;
    },
  ) {}

  async execute(input: { userId: string; password: string }): Promise<void> {
    const { identity, credentials, users, receipts, exports, clock } = this.deps;
    const now = clock.now();
    const user = await users.find(input.userId);
    if (user === null) throw invalidCredentials();

    const counted = await credentials.update(input.userId, (current) => {
      if (isLocked(current.attempts, now)) throw accountLocked(remainingLockMs(current.attempts, now));
      return { ...current, attempts: recordFailedAttempt(current.attempts, now) };
    });
    if (counted === null) throw invalidCredentials();

    const session = typeof input.password === "string" ? await identity.signIn(user.phone, input.password) : null;
    if (session === null) {
      if (isLocked(counted.attempts, now)) throw accountLocked(remainingLockMs(counted.attempts, now));
      throw invalidCredentials();
    }

    await receipts.removeFolder(`users/${input.userId}/`);
    await exports.removeFolder(`users/${input.userId}/`);
    await identity.deleteUser(input.userId);
  }
}
