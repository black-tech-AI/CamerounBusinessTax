/**
 * Account actions and login history against a REAL PostgreSQL (DECISIONS D55).
 * Runs only when TEST_DATABASE_URL points at a disposable database with migrations 0001-0007 applied.
 */
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { PostgresAdminDirectory } from "../../src/infrastructure/postgres/admin-directory";
import {
  PostgresCredentialRepository,
  PostgresUserRepository,
} from "../../src/infrastructure/postgres/auth-repositories";
import { PostgresAccountControl, PostgresLoginHistory } from "../../src/infrastructure/postgres/account-repositories";
import { PostgresAdminRepository } from "../../src/infrastructure/postgres/admin-repositories";
import { Admin } from "../../src/domain/admin/admin";
import { INITIAL_LOGIN_ATTEMPTS } from "../../src/domain/auth/login-attempts";

const url = process.env.TEST_DATABASE_URL;
const describeIfDatabase = url ? describe : describe.skip;

describeIfDatabase("Account control and login history (real PostgreSQL)", () => {
  const pool = new Pool({ connectionString: url, max: 3 });
  const control = new PostgresAccountControl(pool);
  const history = new PostgresLoginHistory(pool);
  const directory = new PostgresAdminDirectory(pool);
  const user = randomUUID();
  const other = randomUUID();
  const adminId = randomUUID();
  const adminEmail = `it-${adminId.slice(0, 8)}@example.test`;
  const phone = `+237651${Math.floor(100000 + Math.random() * 899999)}`;
  const now = Date.now();

  beforeAll(async () => {
    const credentials = new PostgresCredentialRepository(pool);
    const users = new PostgresUserRepository(pool);
    for (const id of [user, other, adminId]) await pool.query("insert into auth.users (id) values ($1)", [id]);
    for (const id of [user, other]) {
      await credentials.createIfAbsent({
        userId: id,
        recoveryCodeHash: "x",
        attempts: INITIAL_LOGIN_ATTEMPTS,
        recoveryAttempts: INITIAL_LOGIN_ATTEMPTS,
      });
    }
    await users.save({ id: user, phone, createdAt: now - 86_400_000, activeBusinessId: null });
    await pool.query(
      "insert into public.admins (id, email, display_name, role) values ($1, $2, 'Integration', 'support')",
      [adminId, adminEmail],
    );
  });

  afterAll(async () => {
    await pool.query("delete from auth.users where id = any($1::uuid[])", [[user, other, adminId]]);
    await pool.end();
  });

  it("suspends once, reports the repeat and the unknown account, and reactivates", async () => {
    const suspension = { at: now, by: adminId, reason: "Fraud suspected" };
    expect(await control.suspension(user)).toBeNull();
    expect(await control.suspend(user, suspension)).toBe("DONE");
    expect(await control.suspend(user, suspension)).toBe("ALREADY_SUSPENDED");
    expect(await control.suspend(randomUUID(), suspension)).toBe("NOT_FOUND");
    expect(await control.suspension(user)).toEqual(suspension);
    expect(await control.suspension(other)).toBeNull();

    expect(await control.reactivate(other)).toBe("NOT_SUSPENDED");
    expect(await control.reactivate(randomUUID())).toBe("NOT_FOUND");
    expect(await control.reactivate(user)).toBe("DONE");
    expect(await control.suspension(user)).toBeNull();
  });

  it("refuses a half-filled suspension at the database level", async () => {
    await expect(
      pool.query("update public.credentials set suspended_at = now() where user_id = $1", [user]),
    ).rejects.toThrow(/credentials_suspension_complete/);
  });

  it("shows suspended accounts in the directory (suspended outranks locked)", async () => {
    await control.suspend(user, { at: now, by: adminId, reason: "Abuse" });
    await pool.query(`update public.credentials set attempts = $2::jsonb where user_id = $1`, [
      user,
      JSON.stringify({ failedAttempts: 5, lockedUntil: now + 600_000 }),
    ]);
    const page = { limit: 50, offset: 0 };
    const suspended = await directory.listUsers({ status: "SUSPENDED", sort: "createdAt", now }, page);
    expect(suspended.items.map((u) => u.id)).toContain(user);
    const locked = await directory.listUsers({ status: "LOCKED", sort: "createdAt", now }, page);
    expect(locked.items.map((u) => u.id)).not.toContain(user);
    const active = await directory.listUsers({ status: "ACTIVE", sort: "createdAt", now }, page);
    expect(active.items.map((u) => u.id)).not.toContain(user);

    const counts = await directory.countUsersByStatus(now);
    expect(counts.suspended).toBeGreaterThanOrEqual(1);
    expect(counts.all).toBeGreaterThanOrEqual(counts.active + counts.locked + counts.suspended);

    const detail = await directory.findUser(user);
    expect(detail?.suspension).toMatchObject({ byEmail: adminEmail, reason: "Abuse" });
    await control.reactivate(user);
    expect((await directory.findUser(user))?.suspension).toBeNull();
  });

  it("records login attempts, clips long fields, lists newest first", async () => {
    await history.record(user, "FAILURE", { ip: "10.0.0.1", userAgent: "ua".repeat(300), appVersion: "v".repeat(50) });
    await history.record(user, "SUCCESS", {});
    const [latest, previous] = await history.recent(user, 20);
    expect(latest).toMatchObject({ result: "SUCCESS", ip: null, userAgent: null, appVersion: null });
    expect(previous.result).toBe("FAILURE");
    expect(previous.userAgent).toHaveLength(200);
    expect(previous.appVersion).toHaveLength(30);
    expect(latest.id).toBeGreaterThan(previous.id);
    expect(await history.recent(other, 20)).toEqual([]);
  });

  it("keeps only the latest 100 entries per account", async () => {
    for (let i = 0; i < 105; i += 1) await history.record(other, i % 2 === 0 ? "FAILURE" : "SUCCESS", {});
    const { rows } = await pool.query("select count(*)::int as n from public.login_history where user_id = $1", [
      other,
    ]);
    expect(rows[0].n).toBe(100);
    expect((await history.recent(other, 500)).length).toBe(100);
    expect((await history.recent(user, 20)).length).toBe(2);
  });
});

describeIfDatabase("Administrator accounts (real PostgreSQL)", () => {
  const pool = new Pool({ connectionString: url, max: 3 });
  const admins = new PostgresAdminRepository(pool);
  const creator = randomUUID();
  const created = randomUUID();
  const email = `new-${created.slice(0, 8)}@example.test`;
  const make = (id: string, mail: string, role: Admin["role"] = "support"): Admin => ({
    id,
    email: mail,
    displayName: "Test",
    role,
    status: "ACTIVE",
    totpSecretSealed: null,
    totpConfirmed: false,
    lastTotpStep: 0,
    attempts: INITIAL_LOGIN_ATTEMPTS,
  });

  beforeAll(async () => {
    for (const id of [creator, created]) await pool.query("insert into auth.users (id) values ($1)", [id]);
    await admins.create(make(creator, `root-${creator.slice(0, 8)}@example.test`, "super_admin"), creator);
  });
  afterAll(async () => {
    await pool.query("delete from auth.users where id = any($1::uuid[])", [[creator, created]]);
    await pool.end();
  });

  it("creates once per e-mail, records who created it, and counts active super admins", async () => {
    const before = await admins.countActiveSuperAdmins();
    expect(before).toBeGreaterThanOrEqual(1);
    expect(await admins.create(make(created, email), creator)).toBe(true);
    expect(await admins.create(make(randomUUID(), email), creator)).toBe(false);
    const { rows } = await pool.query("select created_by from public.admins where id = $1", [created]);
    expect(rows[0].created_by).toBe(creator);
    expect(await admins.countActiveSuperAdmins()).toBe(before);
  });

  it("stores a new role, name and status; disabled super admins are not counted", async () => {
    const before = await admins.countActiveSuperAdmins();
    await admins.update(created, (a) => ({ ...a, role: "super_admin", displayName: "Promu" }));
    expect(await admins.find(created)).toMatchObject({ role: "super_admin", displayName: "Promu" });
    expect(await admins.countActiveSuperAdmins()).toBe(before + 1);
    await admins.update(created, (a) => ({ ...a, status: "DISABLED" }));
    expect(await admins.countActiveSuperAdmins()).toBe(before);
    expect((await admins.find(created))?.status).toBe("DISABLED");
  });
});
