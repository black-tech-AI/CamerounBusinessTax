/** Source of time, so that use cases stay deterministic under test. */
export interface Clock {
  /** Milliseconds since epoch (UTC). */
  now(): number;
}

/** Generates identifiers for entities created by the server. */
export interface IdGenerator {
  next(): string;
}

/** Slow, salted password hashing. */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}

/** Generates the random recovery code (normalized form, see `domain/auth/recovery-code`). */
export interface RecoveryCodeGenerator {
  next(): string;
}
