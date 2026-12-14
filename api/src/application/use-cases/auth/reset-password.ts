import {
  INITIAL_LOGIN_ATTEMPTS,
  isLocked,
  recordFailedAttempt,
  remainingLockMs,
} from "../../../domain/auth/login-attempts";
import { assertValidPassword } from "../../../domain/auth/password-policy";
import { normalizePhoneNumber } from "../../../domain/auth/phone-number";
import { formatRecoveryCode, normalizeRecoveryCode } from "../../../domain/auth/recovery-code";
import { unauthenticatedError } from "../../../domain/shared/errors";
import { CredentialRepository, IdentityProvider } from "../../ports/auth";
import { Clock, PasswordHasher, RecoveryCodeGenerator } from "../../ports/system";
import { accountLocked } from "./errors";

const invalidRecoveryCode = () =>
  unauthenticatedError("INVALID_RECOVERY_CODE", "Numéro ou code de récupération incorrect", { field: "recoveryCode" });

/**
 * UC3: sets a new password with the recovery code given at registration (replaces the SMS of the
 * cahier, see DECISIONS D32). Guesses are counted before the code is checked, in their own counter,
 * so that a locked login can still be recovered. A new recovery code is issued on success.
 */
export class ResetPassword {
  constructor(
    private readonly deps: {
      identity: IdentityProvider;
      credentials: CredentialRepository;
      hasher: PasswordHasher;
      recoveryCodes: RecoveryCodeGenerator;
      clock: Clock;
    },
  ) {}

  async execute(input: {
    phone: string;
    recoveryCode: string;
    newPassword: string;
  }): Promise<{ recoveryCode: string }> {
    const { identity, credentials, hasher, recoveryCodes, clock } = this.deps;
    const phone = normalizePhoneNumber(input.phone);
    const code = normalizeRecoveryCode(input.recoveryCode);
    const password = assertValidPassword(input.newPassword, "newPassword");
    const now = clock.now();

    const userId = await identity.findUserIdByPhone(phone);
    if (userId === null) throw invalidRecoveryCode();

    const counted = await credentials.update(userId, (current) => {
      if (isLocked(current.recoveryAttempts, now)) throw accountLocked(remainingLockMs(current.recoveryAttempts, now));
      return { ...current, recoveryAttempts: recordFailedAttempt(current.recoveryAttempts, now) };
    });
    if (counted === null) throw invalidRecoveryCode();

    if (!(await hasher.verify(code, counted.recoveryCodeHash))) {
      if (isLocked(counted.recoveryAttempts, now)) throw accountLocked(remainingLockMs(counted.recoveryAttempts, now));
      throw invalidRecoveryCode();
    }

    const newCode = recoveryCodes.next();
    const newHash = await hasher.hash(newCode);
    await identity.setPassword(userId, password);
    // The new password also lifts any lock: the person has just proven who they are.
    await credentials.update(userId, (current) => ({
      ...current,
      recoveryCodeHash: newHash,
      attempts: INITIAL_LOGIN_ATTEMPTS,
      recoveryAttempts: INITIAL_LOGIN_ATTEMPTS,
    }));
    await identity.revokeSessions(userId);

    return { recoveryCode: formatRecoveryCode(newCode) };
  }
}
