import { Admin, AdminSession, AuditEntry, AuditRecord } from "../../domain/admin/admin";

export interface AdminRepository {
  find(id: string): Promise<Admin | null>;
  findByEmail(email: string): Promise<Admin | null>;
  /** Stores a new administrator (its identity already exists). False when the e-mail address is taken. */
  create(admin: Admin, createdBy: string): Promise<boolean>;
  countActiveSuperAdmins(): Promise<number>;
  /** Atomically reads the admin, applies `mutate` (which may throw to abort) and stores the result. */
  update(id: string, mutate: (current: Admin) => Admin): Promise<Admin | null>;
}

export interface AdminSessionRepository {
  create(session: AdminSession, ip: string | null): Promise<void>;
  find(tokenHash: string): Promise<AdminSession | null>;
  touch(tokenHash: string, now: number): Promise<void>;
  delete(tokenHash: string): Promise<void>;
  /** Removes every session of the administrator, except the one given (if any). */
  deleteAllOf(adminId: string, exceptTokenHash?: string): Promise<void>;
}

export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
  /** Newest first. `beforeId` continues after the last id of the previous page. */
  list(options: { limit: number; beforeId?: number }): Promise<AuditRecord[]>;
}

/** Password checks and changes for administrators, done by Supabase Auth with real e-mail addresses. */
export interface AdminIdentity {
  /** True when the password is right. No session survives the check. */
  verifyPassword(email: string, password: string): Promise<boolean>;
  setPassword(adminId: string, password: string): Promise<void>;
  /** Creates the sign-in identity of a new administrator and returns its id. `null` when the e-mail is taken. */
  createIdentity(email: string, password: string): Promise<string | null>;
  /** Removes an identity created by `createIdentity` (clean-up after a failure). */
  deleteIdentity(adminId: string): Promise<void>;
}

/** Second factor: RFC 6238 time-based one-time passwords. */
export interface TotpService {
  /** New random secret, base32 encoded. */
  newSecret(): string;
  /** `otpauth://` URI that authenticator apps read from a QR code. */
  uri(email: string, secret: string): string;
  /** The matched 30-second step (tolerance ±1 step), or null when the code is wrong. */
  verify(secret: string, code: string, now: number): number | null;
}

/** Reversible protection of the TOTP secret at rest (needs a server key). */
export interface SecretBox {
  seal(plain: string): string;
  open(sealed: string): string;
}

/** Opaque session tokens: the portal holds the token, the database holds only its hash. */
export interface SessionTokens {
  generate(): string;
  hash(token: string): string;
}
