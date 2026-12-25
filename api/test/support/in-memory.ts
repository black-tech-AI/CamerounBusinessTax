import {
  AccountControl,
  LoginContext,
  LoginEvent,
  LoginHistory,
  LoginOutcome,
  Suspension,
} from "../../src/application/ports/accounts";
/**
 * In-memory implementations of the application ports. They exist for unit tests only and are
 * never part of the deployed code (`tsconfig.build.json` compiles `src/` alone).
 */
import {
  Credential,
  CredentialRepository,
  IdentityProvider,
  Session,
  TokenVerifier,
  UserRepository,
} from "../../src/application/ports/auth";
import { BusinessRepository, FiscalYearRepository } from "../../src/application/ports/business";
import { Alert } from "../../src/domain/checks/alert";
import { DsfStatement } from "../../src/domain/dsf/dsf-statement";
import {
  AlertRepository,
  DsfRepository,
  ExportStorage,
  CategoryRepository,
  CustomerRepository,
  OperationRepository,
  ReceiptStorage,
  StoredFile,
  UploadTarget,
} from "../../src/application/ports/operations";
import { CustomCategory } from "../../src/domain/operations/category";
import { Customer } from "../../src/domain/operations/customer";
import { Operation } from "../../src/domain/operations/operation";
import { Clock, IdGenerator, PasswordHasher, RecoveryCodeGenerator } from "../../src/application/ports/system";
import { User } from "../../src/domain/auth/user";
import { Business } from "../../src/domain/business/business";
import { FiscalYear } from "../../src/domain/business/fiscal-year";
import { conflictError } from "../../src/domain/shared/errors";
import { NOW } from "./factories";

export class FakeClock implements Clock {
  constructor(private current = NOW) {}
  now(): number {
    return this.current;
  }
  advance(ms: number): void {
    this.current += ms;
  }
}

export class SequentialIds implements IdGenerator {
  private counter = 0;
  next(): string {
    this.counter += 1;
    return `id-${this.counter}`;
  }
}

/** Reversible on purpose, so tests can see what was stored; the real hasher is scrypt. */
export class FakeHasher implements PasswordHasher {
  verifyCalls = 0;
  async hash(plain: string): Promise<string> {
    return `hashed(${plain})`;
  }
  async verify(plain: string, hash: string): Promise<boolean> {
    this.verifyCalls += 1;
    return hash === `hashed(${plain})`;
  }
}

export class InMemoryIdentityProvider implements IdentityProvider, TokenVerifier {
  readonly idByPhone = new Map<string, string>();
  readonly passwords = new Map<string, string>();
  readonly revoked: string[] = [];
  readonly deleted: string[] = [];
  signInCalls = 0;
  readonly revokedNow = new Set<string>();
  private counter = 0;

  async findUserIdByPhone(phone: string): Promise<string | null> {
    return this.idByPhone.get(phone) ?? null;
  }
  async createUser(phone: string, password: string): Promise<string> {
    if (this.idByPhone.has(phone)) {
      throw conflictError("PHONE_ALREADY_REGISTERED", "Un compte existe déjà avec ce numéro", { field: "phone" });
    }
    this.counter += 1;
    // A real UUID, like the ones Supabase Auth hands out.
    const id = `00000000-0000-4000-8000-${String(this.counter).padStart(12, "0")}`;
    this.idByPhone.set(phone, id);
    this.passwords.set(id, password);
    return id;
  }
  async setPassword(userId: string, password: string): Promise<void> {
    this.passwords.set(userId, password);
  }
  async signIn(phone: string, password: string): Promise<Session | null> {
    this.signInCalls += 1;
    const id = this.idByPhone.get(phone);
    if (id === undefined || this.passwords.get(id) !== password) return null;
    this.revokedNow.delete(id);
    return { accessToken: `access-${id}`, refreshToken: `refresh-${id}`, expiresIn: 3600 };
  }
  async refresh(refreshToken: string): Promise<Session | null> {
    if (!refreshToken.startsWith("refresh-")) return null;
    const id = refreshToken.slice("refresh-".length);
    return { accessToken: `access-${id}`, refreshToken, expiresIn: 3600 };
  }
  async deleteUser(userId: string): Promise<void> {
    this.deleted.push(userId);
    for (const [phone, id] of this.idByPhone) if (id === userId) this.idByPhone.delete(phone);
  }
  async revokeSessions(userId: string): Promise<void> {
    this.revoked.push(userId);
    this.revokedNow.add(userId);
  }
  async verify(accessToken: string): Promise<string | null> {
    if (!accessToken.startsWith("access-")) return null;
    const id = accessToken.slice("access-".length);
    const known = [...this.idByPhone.values()].includes(id);
    return known && !this.revokedNow.has(id) ? id : null;
  }
}

export class SequentialRecoveryCodes implements RecoveryCodeGenerator {
  private counter = 0;
  next(): string {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    this.counter += 1;
    return `ABCDEFGHJK${letters[Math.floor(this.counter / letters.length) % letters.length]}${letters[this.counter % letters.length]}`;
  }
}

export class InMemoryCredentials implements CredentialRepository {
  readonly store = new Map<string, Credential>();

  async find(userId: string): Promise<Credential | null> {
    return this.store.get(userId) ?? null;
  }
  async createIfAbsent(credential: Credential): Promise<boolean> {
    if (this.store.has(credential.userId)) return false;
    this.store.set(credential.userId, credential);
    return true;
  }
  // Synchronous between read and write, like a transaction.
  async update(userId: string, mutate: (current: Credential) => Credential): Promise<Credential | null> {
    const current = this.store.get(userId);
    if (!current) return null;
    const next = mutate(current);
    this.store.set(userId, next);
    return next;
  }
}

export class InMemoryUsers implements UserRepository {
  readonly store = new Map<string, User>();
  async find(userId: string): Promise<User | null> {
    return this.store.get(userId) ?? null;
  }
  async save(user: User): Promise<void> {
    this.store.set(user.id, user);
  }
}

export class InMemoryBusinesses implements BusinessRepository {
  readonly store = new Map<string, Business>();
  private key = (ownerId: string, id: string) => `${ownerId}/${id}`;

  async list(ownerId: string): Promise<Business[]> {
    return [...this.store.values()].filter((business) => business.ownerId === ownerId);
  }
  async find(ownerId: string, businessId: string): Promise<Business | null> {
    return this.store.get(this.key(ownerId, businessId)) ?? null;
  }
  async save(business: Business): Promise<void> {
    this.store.set(this.key(business.ownerId, business.id), business);
  }
}

export class InMemoryFiscalYears implements FiscalYearRepository {
  readonly store = new Map<string, FiscalYear>();
  private key = (ownerId: string, businessId: string, id: string) => `${ownerId}/${businessId}/${id}`;

  async list(ownerId: string, businessId: string): Promise<FiscalYear[]> {
    return [...this.store.entries()]
      .filter(([key]) => key.startsWith(`${ownerId}/${businessId}/`))
      .map(([, year]) => year);
  }
  async find(ownerId: string, businessId: string, id: string): Promise<FiscalYear | null> {
    return this.store.get(this.key(ownerId, businessId, id)) ?? null;
  }
  async save(ownerId: string, fiscalYear: FiscalYear): Promise<void> {
    this.store.set(this.key(ownerId, fiscalYear.businessId, fiscalYear.id), fiscalYear);
  }
}

export class InMemoryOperations implements OperationRepository {
  readonly store = new Map<string, Operation>();
  private key = (ownerId: string, businessId: string, id: string) => `${ownerId}/${businessId}/${id}`;

  async listByFiscalYear(ownerId: string, businessId: string, fiscalYearId: string): Promise<Operation[]> {
    return [...this.store.entries()]
      .filter(([key, op]) => key.startsWith(`${ownerId}/${businessId}/`) && op.fiscalYearId === fiscalYearId)
      .map(([, op]) => op);
  }
  async find(ownerId: string, businessId: string, id: string): Promise<Operation | null> {
    return this.store.get(this.key(ownerId, businessId, id)) ?? null;
  }
  async save(ownerId: string, operation: Operation): Promise<void> {
    this.store.set(this.key(ownerId, operation.businessId, operation.id), operation);
  }
  async listChangedSince(
    ownerId: string,
    businessId: string,
    after: { modifiedAt: number; id: string } | null,
    limit: number,
  ): Promise<Operation[]> {
    return [...this.store.entries()]
      .filter(([key]) => key.startsWith(`${ownerId}/${businessId}/`))
      .map(([, op]) => op)
      .filter(
        (op) =>
          after === null ||
          op.modifiedAt > after.modifiedAt ||
          (op.modifiedAt === after.modifiedAt && op.id > after.id),
      )
      .sort((a, b) => a.modifiedAt - b.modifiedAt || (a.id < b.id ? -1 : 1))
      .slice(0, limit);
  }
}

export class InMemoryCategories implements CategoryRepository {
  readonly store = new Map<string, CustomCategory>();
  private key = (ownerId: string, businessId: string, code: string) => `${ownerId}/${businessId}/${code}`;

  async listCustom(ownerId: string, businessId: string): Promise<CustomCategory[]> {
    return [...this.store.entries()].filter(([key]) => key.startsWith(`${ownerId}/${businessId}/`)).map(([, c]) => c);
  }
  async find(ownerId: string, businessId: string, code: string): Promise<CustomCategory | null> {
    return this.store.get(this.key(ownerId, businessId, code)) ?? null;
  }
  async save(ownerId: string, category: CustomCategory): Promise<void> {
    this.store.set(this.key(ownerId, category.businessId, category.code), category);
  }
}

export class InMemoryCustomers implements CustomerRepository {
  readonly store = new Map<string, Customer>();
  async list(ownerId: string, businessId: string): Promise<Customer[]> {
    return [...this.store.entries()].filter(([key]) => key.startsWith(`${ownerId}/${businessId}/`)).map(([, c]) => c);
  }
  async save(ownerId: string, customer: Customer): Promise<void> {
    this.store.set(`${ownerId}/${customer.businessId}/${customer.id}`, customer);
  }
}

export class InMemoryReceiptStorage implements ReceiptStorage {
  readonly files = new Map<string, StoredFile>();
  readonly removed: string[] = [];
  readonly targets: string[] = [];
  async createUploadTarget(path: string): Promise<UploadTarget> {
    this.targets.push(path);
    return { uploadUrl: `https://storage.test/upload/${path}`, token: "upload-token" };
  }
  async describe(path: string): Promise<StoredFile | null> {
    return this.files.get(path) ?? null;
  }
  async remove(path: string): Promise<void> {
    this.removed.push(path);
    this.files.delete(path);
  }
  async removeFolder(folder: string): Promise<void> {
    for (const path of [...this.files.keys()]) if (path.startsWith(folder)) this.files.delete(path);
  }
}

export class InMemoryAlerts implements AlertRepository {
  readonly store = new Map<string, Alert[]>();
  private key = (ownerId: string, businessId: string, fiscalYearId: string) =>
    `${ownerId}/${businessId}/${fiscalYearId}`;

  async list(ownerId: string, businessId: string, fiscalYearId: string): Promise<Alert[]> {
    return [...(this.store.get(this.key(ownerId, businessId, fiscalYearId)) ?? [])];
  }
  async replaceAll(ownerId: string, businessId: string, fiscalYearId: string, alerts: readonly Alert[]): Promise<void> {
    this.store.set(this.key(ownerId, businessId, fiscalYearId), [...alerts]);
  }
}

export class InMemoryDsf implements DsfRepository {
  readonly store = new Map<string, DsfStatement>();
  private key = (ownerId: string, fiscalYearId: string) => `${ownerId}/${fiscalYearId}`;

  async find(ownerId: string, _businessId: string, fiscalYearId: string): Promise<DsfStatement | null> {
    return this.store.get(this.key(ownerId, fiscalYearId)) ?? null;
  }
  async save(ownerId: string, _businessId: string, fiscalYearId: string, statement: DsfStatement): Promise<void> {
    this.store.set(this.key(ownerId, fiscalYearId), statement);
  }
}

export class InMemoryExportStorage implements ExportStorage {
  readonly files = new Map<string, { content: Uint8Array; contentType: string }>();
  async save(path: string, content: Uint8Array, contentType: string): Promise<void> {
    this.files.set(path, { content, contentType });
  }
  async removeFolder(folder: string): Promise<void> {
    for (const path of [...this.files.keys()]) if (path.startsWith(folder)) this.files.delete(path);
  }
  async createDownloadUrl(path: string, validForSeconds: number): Promise<string> {
    return `https://storage.test/download/${path}?expires=${validForSeconds}`;
  }
}

/** Suspension and sign-in history held in memory (tests only). */
export class InMemoryAccountControl implements AccountControl {
  readonly store = new Map<string, Suspension>();
  /** Accounts that exist (the test app registers them through the credentials store). */
  constructor(private readonly known: () => Iterable<string>) {}

  async suspension(userId: string): Promise<Suspension | null> {
    return this.store.get(userId) ?? null;
  }
  async suspend(userId: string, suspension: Suspension) {
    if (![...this.known()].includes(userId)) return "NOT_FOUND" as const;
    if (this.store.has(userId)) return "ALREADY_SUSPENDED" as const;
    this.store.set(userId, suspension);
    return "DONE" as const;
  }
  async reactivate(userId: string) {
    if (![...this.known()].includes(userId)) return "NOT_FOUND" as const;
    return this.store.delete(userId) ? ("DONE" as const) : ("NOT_SUSPENDED" as const);
  }
}

export class InMemoryLoginHistory implements LoginHistory {
  readonly events: (LoginEvent & { userId: string })[] = [];
  private next = 1;
  failNext = false;
  async record(userId: string, result: LoginOutcome, context: LoginContext): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("history unavailable");
    }
    this.events.push({
      id: this.next++,
      userId,
      at: this.events.length,
      result,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      appVersion: context.appVersion ?? null,
    });
  }
  async recent(userId: string, limit: number): Promise<LoginEvent[]> {
    return this.events
      .filter((event) => event.userId === userId)
      .reverse()
      .slice(0, limit)
      .map(({ userId: _ignored, ...event }) => event);
  }
}
