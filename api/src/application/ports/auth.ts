import { LoginAttemptState } from "../../domain/auth/login-attempts";
import { User } from "../../domain/auth/user";

/** What the mobile app keeps to call the API: sent as `Authorization: Bearer <accessToken>`. */
export interface Session {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** Lifetime of the access token, in seconds. */
  readonly expiresIn: number;
}

/** The identity provider (Supabase Auth) as seen by the application. It owns the passwords. */
export interface IdentityProvider {
  findUserIdByPhone(phone: string): Promise<string | null>;
  /** Creates a confirmed identity for a phone number. Fails with a conflict if it already exists. */
  createUser(phone: string, password: string): Promise<string>;
  /** Sets a new password. */
  setPassword(userId: string, password: string): Promise<void>;
  /** Checks the password and opens a session, or returns null when the password is wrong. */
  signIn(phone: string, password: string): Promise<Session | null>;
  /** Exchanges a refresh token for a new session, or returns null when it is no longer valid. */
  refresh(refreshToken: string): Promise<Session | null>;
  deleteUser(userId: string): Promise<void>;
  /** Invalidates every session of the user. */
  revokeSessions(userId: string): Promise<void>;
}

/** Checks the access token the app sends with each request. */
export interface TokenVerifier {
  /** The id of the signed-in user, or null when the token is invalid, expired or revoked. */
  verify(accessToken: string): Promise<string | null>;
}

/** Server-only security data of an account. Passwords are not here: the identity provider holds them. */
export interface Credential {
  readonly userId: string;
  /** Hash of the recovery code shown once to the person. */
  readonly recoveryCodeHash: string;
  readonly attempts: LoginAttemptState;
  readonly recoveryAttempts: LoginAttemptState;
}

export interface CredentialRepository {
  find(userId: string): Promise<Credential | null>;
  /** Stores the credential unless one already exists. Returns whether it was stored. */
  createIfAbsent(credential: Credential): Promise<boolean>;
  /**
   * Atomically reads the credential, applies `mutate` and stores the result.
   * `mutate` may throw to abort without writing. Returns the stored credential,
   * or null when the user has no credential.
   */
  update(userId: string, mutate: (current: Credential) => Credential): Promise<Credential | null>;
}

export interface UserRepository {
  find(userId: string): Promise<User | null>;
  save(user: User): Promise<void>;
}
