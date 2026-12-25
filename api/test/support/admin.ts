import { randomUUID } from "node:crypto";
import { AdminIdentity, AdminRepository, AdminSessionRepository, AuditLog } from "../../src/application/ports/admin";
import { Admin, AdminRole, AdminSession, AuditEntry, AuditRecord } from "../../src/domain/admin/admin";
import { INITIAL_LOGIN_ATTEMPTS } from "../../src/domain/auth/login-attempts";
import { AdminDirectory, BusinessRow, OperationFilter, PageRequest } from "../../src/application/ports/admin-directory";
import { AdminPorts } from "../../src/interface/container";
import { AesSecretBox, RandomSessionTokens } from "../../src/infrastructure/security/secret-box";
import { Rfc6238Totp, base32Decode, hotp } from "../../src/infrastructure/security/totp";

export class InMemoryAdmins implements AdminRepository {
  readonly store = new Map<string, Admin>();
  async find(id: string) {
    return this.store.get(id) ?? null;
  }
  async findByEmail(email: string) {
    return [...this.store.values()].find((admin) => admin.email === email) ?? null;
  }
  async create(admin: Admin) {
    if ([...this.store.values()].some((existing) => existing.email === admin.email)) return false;
    this.store.set(admin.id, admin);
    return true;
  }
  async countActiveSuperAdmins() {
    return [...this.store.values()].filter((a) => a.role === "super_admin" && a.status === "ACTIVE").length;
  }
  async update(id: string, mutate: (current: Admin) => Admin) {
    const current = this.store.get(id);
    if (!current) return null;
    const next = mutate(current);
    this.store.set(id, next);
    return next;
  }
}

export class InMemoryAdminSessions implements AdminSessionRepository {
  readonly store = new Map<string, AdminSession>();
  async create(session: AdminSession) {
    this.store.set(session.tokenHash, session);
  }
  async find(tokenHash: string) {
    return this.store.get(tokenHash) ?? null;
  }
  async touch(tokenHash: string, now: number) {
    const session = this.store.get(tokenHash);
    if (session) this.store.set(tokenHash, { ...session, lastSeenAt: now });
  }
  async delete(tokenHash: string) {
    this.store.delete(tokenHash);
  }
  async deleteAllOf(adminId: string, except?: string) {
    for (const [hash, session] of this.store)
      if (session.adminId === adminId && hash !== except) this.store.delete(hash);
  }
}

export class InMemoryAudit implements AuditLog {
  readonly entries: AuditRecord[] = [];
  async record(entry: AuditEntry) {
    this.entries.push({ ...entry, id: this.entries.length + 1, at: Date.now() });
  }
  async list(options: { limit: number; beforeId?: number }) {
    return this.entries
      .filter((entry) => options.beforeId === undefined || entry.id < options.beforeId)
      .sort((a, b) => b.id - a.id)
      .slice(0, options.limit);
  }
}

export class FakeAdminIdentity implements AdminIdentity {
  readonly passwords = new Map<string, string>(); // admin id -> password
  constructor(private readonly admins: InMemoryAdmins) {}
  async verifyPassword(email: string, password: string) {
    const admin = await this.admins.findByEmail(email);
    return admin !== null && this.passwords.get(admin.id) === password;
  }
  async setPassword(adminId: string, password: string) {
    this.passwords.set(adminId, password);
  }
  readonly identities = new Map<string, string>(); // e-mail -> id of identities created through the port
  async createIdentity(email: string, password: string) {
    if (this.identities.has(email) || [...this.admins.store.values()].some((a) => a.email === email)) return null;
    const id = randomUUID();
    this.identities.set(email, id);
    this.passwords.set(id, password);
    return id;
  }
  async deleteIdentity(adminId: string) {
    for (const [email, id] of this.identities) if (id === adminId) this.identities.delete(email);
    this.passwords.delete(adminId);
  }
}

/**
 * Records what the routes ask for and answers with small fixed rows. The SQL itself is checked against a
 * real PostgreSQL in test/integration; here only routing, validation, roles, masking and audit are tested.
 */
export class RecordingDirectory implements AdminDirectory {
  readonly calls: { method: string; args: unknown[] }[] = [];
  lockedUntil: number | null = null;
  suspendedAt: number | null = null;
  private record<T>(method: string, args: unknown[], result: T): Promise<T> {
    this.calls.push({ method, args });
    return Promise.resolve(result);
  }
  private page<T>(items: T[], page: PageRequest) {
    return { items, total: items.length, limit: page.limit, offset: page.offset };
  }
  listUsers(filter: unknown, page: PageRequest) {
    const row = {
      id: "00000000-0000-4000-8000-000000000001",
      phone: "+237650000001",
      createdAt: 1,
      businessCount: 1,
      lockedUntil: this.lockedUntil,
      suspendedAt: this.suspendedAt,
    };
    return this.record("listUsers", [filter, page], this.page([row], page));
  }
  countUsersByStatus() {
    return this.record("countUsersByStatus", [], { all: 1, active: 1, locked: 0, suspended: 0 });
  }
  findUser(id: string) {
    if (id !== "00000000-0000-4000-8000-000000000001") return this.record("findUser", [id], null);
    return this.record("findUser", [id], {
      id,
      phone: "+237650000001",
      createdAt: 1,
      businessCount: 0,
      lockedUntil: this.lockedUntil,
      suspendedAt: this.suspendedAt,
      activeBusinessId: null,
      failedAttempts: 0,
      suspension:
        this.suspendedAt === null ? null : { at: this.suspendedAt, byEmail: "root@example.org", reason: "Fraude" },
    });
  }
  listBusinesses(
    filter: unknown,
    page: PageRequest,
  ): Promise<{ items: BusinessRow[]; total: number; limit: number; offset: number }> {
    return this.record("listBusinesses", [filter, page], this.page([], page));
  }
  findBusiness(ownerId: string, businessId: string): Promise<BusinessRow | null> {
    return this.record("findBusiness", [ownerId, businessId], null);
  }
  listFiscalYears(filter: unknown, page: PageRequest) {
    return this.record("listFiscalYears", [filter, page], this.page([], page));
  }
  dsfBanner(year: number | undefined) {
    return this.record("dsfBanner", [year], { generatedCount: 0, readyOrExportedCount: 0, blockedCount: 0 });
  }
  listOperations(filter: OperationFilter, page: PageRequest) {
    const row = {
      ownerId: "o",
      businessId: "b",
      businessName: "Boutique",
      id: "op",
      fiscalYearId: "fy",
      date: "2026-01-02",
      type: "SALE" as const,
      amount: 10,
      categoryCode: "701",
      paymentMethod: "CASH",
      status: "ACTIVE" as const,
      receiptCount: 0,
      version: 1,
      createdAt: 1,
      modifiedAt: 1,
    };
    return this.record("listOperations", [filter, page], this.page([row], page));
  }
  listAlerts(filter: unknown, page: PageRequest) {
    return this.record("listAlerts", [filter, page], this.page([], page));
  }
  openAlertsOf(ownerId: string, businessId: string) {
    return this.record("openAlertsOf", [ownerId, businessId], []);
  }
  listPayments(filter: unknown, page: PageRequest) {
    const row = {
      ownerId: "o",
      businessId: "b",
      operationId: "op",
      id: "pay",
      payerPhone: "+237677777777",
      amount: 100,
      operator: "MTN" as const,
      status: "SUCCESSFUL" as const,
      reason: null,
      createdAt: 1,
    };
    return this.record("listPayments", [filter, page], this.page([row], page));
  }
  listAdmins() {
    return this.record("listAdmins", [], []);
  }
  overview(now: number) {
    return this.record("overview", [now], {
      users: { total: 1, newLast7Days: 1, newLast30Days: 1, locked: 0, suspended: 0 },
      businesses: { total: 0 },
      fiscalYears: { OPEN: 0, IN_PREPARATION: 0, BLOCKED: 0, READY: 0, GENERATED: 0, EXPORTED: 0, CLOSED: 0 },
      operations: { total: 0, createdLast7Days: 0, cancelled: 0 },
      alerts: { openBlocking: 0, openWarning: 0 },
      payments: { pending: 0, successful: 0, failed: 0, successfulAmount: 0 },
    });
  }
  search(text: string, limit: number, now: number) {
    return this.record("search", [text, limit, now], { users: [], businesses: [] });
  }
}

export function createAdminPorts() {
  const admins = new InMemoryAdmins();
  const identity = new FakeAdminIdentity(admins);
  const sessions = new InMemoryAdminSessions();
  const audit = new InMemoryAudit();
  const directory = new RecordingDirectory();
  const ports: AdminPorts = {
    admins,
    sessions,
    audit,
    identity,
    totp: new Rfc6238Totp(),
    box: new AesSecretBox(Buffer.alloc(32, 7).toString("base64")),
    tokens: new RandomSessionTokens(),
    directory,
  };
  return { ports, admins, identity, sessions, audit, directory };
}

export const ADMIN_PASSWORD = "MotDePasseAdmin12";

/** Seeds an administrator (what the bootstrap script does in production). */
export function seedAdmin(
  parts: ReturnType<typeof createAdminPorts>,
  options: { email?: string; role?: AdminRole; status?: Admin["status"] } = {},
): Admin {
  const admin: Admin = {
    id: randomUUID(),
    email: options.email ?? "root@example.org",
    displayName: "Admin Test",
    role: options.role ?? "super_admin",
    status: options.status ?? "ACTIVE",
    totpSecretSealed: null,
    totpConfirmed: false,
    lastTotpStep: 0,
    attempts: INITIAL_LOGIN_ATTEMPTS,
  };
  parts.admins.store.set(admin.id, admin);
  parts.identity.passwords.set(admin.id, ADMIN_PASSWORD);
  return admin;
}

/** The code an authenticator app would show for `secret` at `nowMs`. */
export const totpCode = (secret: string, nowMs: number, stepOffset = 0): string =>
  hotp(base32Decode(secret), Math.floor(nowMs / 1000 / 30) + stepOffset);

/** Full sign-in through the real routes (password, then authenticator code). Returns the session token. */
export async function signInAdmin(
  h: { app: import("express").Express; adminParts: ReturnType<typeof createAdminPorts>; ports: { clock: unknown } },
  email: string,
): Promise<string> {
  const request = (await import("supertest")).default;
  const clock = h.ports.clock as { now(): number; advance(ms: number): void };
  const first = await request(h.app).post("/v1/admin/auth/login").send({ email, password: ADMIN_PASSWORD });
  const pending = first.body.pendingToken as string;
  const enrol = await request(h.app).post("/v1/admin/auth/totp/enrol").set("Authorization", `Bearer ${pending}`);
  const step = Math.floor(clock.now() / 30000) + 1;
  const code = totpCode(enrol.body.secret as string, step * 30000);
  clock.advance(30000);
  const verify = await request(h.app)
    .post("/v1/admin/auth/totp/verify")
    .set("Authorization", `Bearer ${pending}`)
    .send({ code });
  return verify.body.sessionToken as string;
}
