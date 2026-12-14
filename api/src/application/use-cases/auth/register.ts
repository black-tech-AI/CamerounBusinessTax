import { INITIAL_LOGIN_ATTEMPTS } from "../../../domain/auth/login-attempts";
import { assertValidPassword } from "../../../domain/auth/password-policy";
import { normalizePhoneNumber } from "../../../domain/auth/phone-number";
import { formatRecoveryCode } from "../../../domain/auth/recovery-code";
import { createUser, User } from "../../../domain/auth/user";
import { conflictError, unauthenticatedError } from "../../../domain/shared/errors";
import { CredentialRepository, IdentityProvider, Session, UserRepository } from "../../ports/auth";
import { Clock, PasswordHasher, RecoveryCodeGenerator } from "../../ports/system";

export interface RegisterResult {
  user: User;
  session: Session;
  /** Shown once: only its hash is kept. Without it and without the password, the account is lost. */
  recoveryCode: string;
}

/** UC1: creates an account from a Cameroonian phone number and a password. */
export class Register {
  constructor(
    private readonly deps: {
      identity: IdentityProvider;
      credentials: CredentialRepository;
      users: UserRepository;
      hasher: PasswordHasher;
      recoveryCodes: RecoveryCodeGenerator;
      clock: Clock;
    },
  ) {}

  async execute(input: { phone: string; password: string }): Promise<RegisterResult> {
    const { identity, credentials, users, hasher, recoveryCodes, clock } = this.deps;
    const phone = normalizePhoneNumber(input.phone);
    const password = assertValidPassword(input.password);
    const alreadyRegistered = () =>
      conflictError("PHONE_ALREADY_REGISTERED", "Un compte existe déjà avec ce numéro", { field: "phone" });

    let userId = await identity.findUserIdByPhone(phone);
    let createdHere = false;
    if (userId === null) {
      userId = await identity.createUser(phone, password);
      createdHere = true;
    } else {
      // An identity without credentials is the leftover of an interrupted registration: it is adopted.
      if ((await credentials.find(userId)) !== null) throw alreadyRegistered();
      await identity.setPassword(userId, password);
    }

    try {
      const recoveryCode = recoveryCodes.next();
      const created = await credentials.createIfAbsent({
        userId,
        recoveryCodeHash: await hasher.hash(recoveryCode),
        attempts: INITIAL_LOGIN_ATTEMPTS,
        recoveryAttempts: INITIAL_LOGIN_ATTEMPTS,
      });
      if (!created) throw alreadyRegistered();

      const user = createUser({ id: userId, phone, now: clock.now() });
      await users.save(user);

      const session = await identity.signIn(phone, password);
      if (session === null) throw unauthenticatedError("INVALID_CREDENTIALS", "Connexion impossible, réessayez");
      return { user, session, recoveryCode: formatRecoveryCode(recoveryCode) };
    } catch (error) {
      // Do not leave a half-created account behind: deleting the identity cascades to profile and credentials.
      if (createdHere) await identity.deleteUser(userId).catch(() => undefined);
      throw error;
    }
  }
}
