/**
 * Back-office read queries against a REAL PostgreSQL (DECISIONS D54).
 *
 * Runs only when TEST_DATABASE_URL points at a disposable database where migrations 0001-0006 are applied
 * (a local PostgreSQL with stub `auth`/`storage` schemas, or a dedicated Supabase test project):
 *   set TEST_DATABASE_URL=postgresql://postgres@localhost:5432/cbt_test
 *   npm run test:integration
 * Data is written through the application's own repositories, so the stored shapes are the real ones,
 * and every row created here is removed at the end (cascade from the auth user).
 */
import { randomUUID } from "node:crypto";
import request from "supertest";
import { Pool } from "pg";
import { PostgresAdminDirectory } from "../../src/infrastructure/postgres/admin-directory";
import {
  PostgresCredentialRepository,
  PostgresUserRepository,
} from "../../src/infrastructure/postgres/auth-repositories";
import {
  PostgresAlertRepository,
  PostgresBusinessRepository,
  PostgresDsfRepository,
  PostgresFiscalYearRepository,
  PostgresOperationRepository,
} from "../../src/infrastructure/postgres/document-repositories";
import { PostgresPaymentRequestRepository } from "../../src/infrastructure/postgres/payment-repositories";
import { INITIAL_LOGIN_ATTEMPTS } from "../../src/domain/auth/login-attempts";
import { createBusiness } from "../../src/domain/business/business";
import { openFiscalYear } from "../../src/domain/business/fiscal-year";
import { aReceipt, anAlert, expenseInput, makeOperation, purchaseInput, saleInput } from "../support/factories";
import { aStatement } from "../support/statement";
import { createAdminPorts, seedAdmin, signInAdmin } from "../support/admin";
import { createTestApp } from "../support/app";
import { PostgresCategoryRepository } from "../../src/infrastructure/postgres/document-repositories";

const url = process.env.TEST_DATABASE_URL;
const describeIfDatabase = url ? describe : describe.skip;

describeIfDatabase("PostgresAdminDirectory (real PostgreSQL)", () => {
  const pool = new Pool({ connectionString: url, max: 3 });
  const directory = new PostgresAdminDirectory(pool);
  const now = Date.now();
  const page = { limit: 50, offset: 0 };
  const tag = randomUUID().slice(0, 8);
  const ownerA = randomUUID();
  const ownerB = randomUUID();
  const phoneA = `+237650${Math.floor(100000 + Math.random() * 899999)}`;
  const phoneB = `+237690${Math.floor(100000 + Math.random() * 899999)}`;
  const bizA = `biz-a-${tag}`;
  const bizB = `biz-b-${tag}`;
  const yearA = `fy-a-${tag}`;
  const yearB = `fy-b-${tag}`;

  beforeAll(async () => {
    const users = new PostgresUserRepository(pool);
    const credentials = new PostgresCredentialRepository(pool);
    const businesses = new PostgresBusinessRepository(pool);
    const years = new PostgresFiscalYearRepository(pool);
    const operations = new PostgresOperationRepository(pool);
    for (const id of [ownerA, ownerB]) await pool.query("insert into auth.users (id) values ($1)", [id]);

    // A is locked (5 failures, lock still running), B is not.
    await credentials.createIfAbsent({
      userId: ownerA,
      recoveryCodeHash: "x",
      attempts: { failedAttempts: 5, lockedUntil: now + 10 * 60_000 },
      recoveryAttempts: INITIAL_LOGIN_ATTEMPTS,
    });
    await credentials.createIfAbsent({
      userId: ownerB,
      recoveryCodeHash: "x",
      attempts: INITIAL_LOGIN_ATTEMPTS,
      recoveryAttempts: INITIAL_LOGIN_ATTEMPTS,
    });
    await users.save({ id: ownerA, phone: phoneA, createdAt: now - 2 * 86_400_000, activeBusinessId: bizA });
    await users.save({ id: ownerB, phone: phoneB, createdAt: now - 40 * 86_400_000, activeBusinessId: bizB });

    const biz = (id: string, ownerId: string, name: string, regime: string, niu: string | null) =>
      createBusiness({
        id,
        ownerId,
        now,
        input: { name, activityType: "Commerce", taxpayerNumber: niu, regime },
      });
    await businesses.save(biz(bizA, ownerA, `Boutique 100%_${tag}`, "SIMPLIFIED", "M012345678901A"));
    await businesses.save(biz(bizB, ownerB, `Atelier ${tag}`, "REAL", null));

    await years.save(ownerA, {
      ...openFiscalYear({ id: yearA, businessId: bizA, startDate: "2026-01-01", now }),
      status: "BLOCKED",
    });
    await years.save(ownerB, {
      ...openFiscalYear({ id: yearB, businessId: bizB, startDate: "2025-01-01", now }),
      status: "CLOSED",
      closedAt: now,
    });

    const base = { businessId: bizA, fiscalYearId: yearA };
    await operations.save(ownerA, { ...makeOperation(saleInput(), {}, `sale-${tag}-01`), ...base });
    await operations.save(ownerA, {
      ...makeOperation(purchaseInput(), { receipts: [aReceipt(`rc${tag}`)] }, `purch-${tag}-01`),
      ...base,
    });
    await operations.save(ownerA, {
      ...makeOperation(
        expenseInput(),
        { status: "CANCELLED", cancelledAt: now, cancelReason: "Erreur" },
        `exp-${tag}-01`,
      ),
      ...base,
    });

    await new PostgresAlertRepository(pool).replaceAll(ownerA, bizA, yearA, [
      anAlert({
        id: `${yearA}__KEY1`,
        key: "KEY1",
        fiscalYearId: yearA,
        severity: "BLOCKING",
        code: "MISSING_CATEGORY",
      }),
      anAlert({ id: `${yearA}__KEY2`, key: "KEY2", fiscalYearId: yearA, severity: "WARNING" }),
      anAlert({ id: `${yearA}__KEY3`, key: "KEY3", fiscalYearId: yearA, resolved: true, resolvedAt: now }),
    ]);
    await new PostgresDsfRepository(pool).save(ownerA, bizA, yearA, aStatement({ generatedAt: now }));
    await new PostgresPaymentRequestRepository(pool).create({
      id: `pay-${tag}-01`,
      ownerId: ownerA,
      businessId: bizA,
      operationId: `sale-${tag}-01`,
      payerPhone: "+237677777777",
      amount: 100,
      currency: "XAF",
      operator: "MTN",
      status: "SUCCESSFUL",
      reason: null,
      providerReference: `ref-${tag}`,
      createdAt: now,
      modifiedAt: now,
    });
  });

  afterAll(async () => {
    await pool.query("delete from auth.users where id = any($1::uuid[])", [[ownerA, ownerB]]);
    await pool.end();
  });

  it("lists users with their business count and lock, filtered by status and search", async () => {
    const found = await directory.listUsers({ search: phoneA, sort: "createdAt", now }, page);
    expect(found.total).toBe(1);
    expect(found.items[0]).toMatchObject({ id: ownerA, phone: phoneA, businessCount: 1 });
    expect(found.items[0].lockedUntil).toBeGreaterThan(now);

    const locked = await directory.listUsers({ status: "LOCKED", sort: "createdAt", now }, { limit: 100, offset: 0 });
    expect(locked.items.map((u) => u.id)).toContain(ownerA);
    expect(locked.items.map((u) => u.id)).not.toContain(ownerB);
    const active = await directory.listUsers({ search: phoneB, status: "ACTIVE", sort: "createdAt", now }, page);
    expect(active.items.map((u) => u.id)).toEqual([ownerB]);
    const recent = await directory.listUsers(
      { search: "+237", signedUpLast7Days: true, sort: "createdAt", now },
      { limit: 100, offset: 0 },
    );
    expect(recent.items.map((u) => u.id)).toContain(ownerA);
    expect(recent.items.map((u) => u.id)).not.toContain(ownerB);
  });

  it("treats % and _ in a search as ordinary characters", async () => {
    expect((await directory.listUsers({ search: "%", sort: "createdAt", now }, page)).total).toBe(0);
    const biz = await directory.listBusinesses({ search: `100%_${tag}` }, page);
    expect(biz.items.map((b) => b.id)).toEqual([bizA]);
    expect((await directory.listBusinesses({ search: "100__" }, page)).items.map((b) => b.id)).not.toContain(bizA);
  });

  it("is not fooled by SQL in a search term", async () => {
    const result = await directory.listUsers({ search: "x' or '1'='1", sort: "createdAt", now }, page);
    expect(result.total).toBe(0);
    await expect(directory.listBusinesses({ search: "'; drop table public.users; --" }, page)).resolves.toBeDefined();
    expect((await pool.query("select count(*)::int as n from public.users")).rows[0].n).toBeGreaterThan(0);
  });

  it("counts users by status", async () => {
    const counts = await directory.countUsersByStatus(now);
    expect(counts.all).toBeGreaterThanOrEqual(2);
    expect(counts.locked).toBeGreaterThanOrEqual(1);
    expect(counts.active + counts.locked).toBe(counts.all);
  });

  it("finds one user, and nothing for an unknown or malformed id", async () => {
    expect(await directory.findUser(ownerA)).toMatchObject({
      phone: phoneA,
      failedAttempts: 5,
      activeBusinessId: bizA,
    });
    expect(await directory.findUser(randomUUID())).toBeNull();
    expect(await directory.findUser("not-a-uuid")).toBeNull();
  });

  it("lists businesses with their counters, owner phone and regime filter", async () => {
    const all = await directory.listBusinesses({ search: tag }, page);
    expect(all.total).toBe(2);
    const a = all.items.find((b) => b.id === bizA)!;
    expect(a).toMatchObject({
      ownerId: ownerA,
      ownerPhone: phoneA,
      regime: "SIMPLIFIED",
      fiscalYearCount: 1,
      operationCount: 3,
    });
    const real = await directory.listBusinesses({ search: tag, regime: "REAL" }, page);
    expect(real.items.map((b) => b.id)).toEqual([bizB]);
    expect((await directory.listBusinesses({ ownerId: ownerA }, page)).items.map((b) => b.id)).toEqual([bizA]);
    expect((await directory.findBusiness(ownerA, bizA))?.name).toContain(tag);
    expect(await directory.findBusiness(ownerB, bizA)).toBeNull();
  });

  it("lists fiscal years with blocking alerts, DSF date and operations count", async () => {
    const result = await directory.listFiscalYears({ businessId: bizA }, page);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: yearA,
      status: "BLOCKED",
      operationCount: 3,
      openBlockingAlerts: 1,
      dsfGeneratedAt: now,
      businessName: expect.stringContaining(tag),
    });
    const filtered = await directory.listFiscalYears({ search: tag, year: 2025, status: "CLOSED" }, page);
    expect(filtered.items.map((y) => y.id)).toEqual([yearB]);
    expect(filtered.items[0].dsfGeneratedAt).toBeNull();
  });

  it("computes the DSF banner", async () => {
    const banner = await directory.dsfBanner(2026);
    expect(banner.blockedCount).toBeGreaterThanOrEqual(1);
    const all = await directory.dsfBanner(undefined);
    expect(all.generatedCount).toBeGreaterThanOrEqual(1); // year B is CLOSED
  });

  it("lists operations with filters on type, receipt, status, period", async () => {
    const mine = { ownerId: ownerA, businessId: bizA };
    const all = await directory.listOperations(mine, page);
    expect(all.total).toBe(3);
    expect((await directory.listOperations({ ...mine, type: "SALE" }, page)).items).toHaveLength(1);
    const withReceipt = await directory.listOperations({ ...mine, receipt: "with" }, page);
    expect(withReceipt.items.map((o) => o.type)).toEqual(["PURCHASE"]);
    expect(withReceipt.items[0].receiptCount).toBe(1);
    expect((await directory.listOperations({ ...mine, receipt: "without" }, page)).total).toBe(2);
    expect((await directory.listOperations({ ...mine, status: "CANCELLED" }, page)).items.map((o) => o.type)).toEqual([
      "EXPENSE",
    ]);
    expect(
      (await directory.listOperations({ ...mine, from: "2026-03-08", to: "2026-03-31" }, page)).items.map(
        (o) => o.date,
      ),
    ).toEqual(["2026-03-20", "2026-03-10"]);
    expect((await directory.listOperations({ ...mine, paymentMethod: "MTN_MOMO" }, page)).total).toBe(1);
    const sale = all.items.find((o) => o.type === "SALE")!;
    expect(sale).toMatchObject({
      amount: 30000,
      categoryCode: "701",
      paymentMethod: "MTN_MOMO",
      businessName: expect.stringContaining(tag),
    });
  });

  it("paginates with a stable total", async () => {
    const first = await directory.listOperations({ ownerId: ownerA, businessId: bizA }, { limit: 2, offset: 0 });
    const second = await directory.listOperations({ ownerId: ownerA, businessId: bizA }, { limit: 2, offset: 2 });
    expect(first.total).toBe(3);
    expect(first.items).toHaveLength(2);
    expect(second.items).toHaveLength(1);
    expect(new Set([...first.items, ...second.items].map((o) => o.id)).size).toBe(3);
  });

  it("lists open alerts, blocking first, and resolved ones only on request", async () => {
    const open = await directory.openAlertsOf(ownerA, bizA);
    expect(open.map((a) => a.severity)).toEqual(["BLOCKING", "WARNING"]);
    const defaults = await directory.listAlerts({ includeResolved: false, businessId: bizA, ownerId: ownerA }, page);
    expect(defaults.total).toBe(2);
    const withResolved = await directory.listAlerts({ includeResolved: true, businessId: bizA, ownerId: ownerA }, page);
    expect(withResolved.total).toBe(3);
    const blocking = await directory.listAlerts(
      { includeResolved: false, severity: "BLOCKING", businessId: bizA, ownerId: ownerA },
      page,
    );
    expect(blocking.items.map((a) => a.code)).toEqual(["MISSING_CATEGORY"]);
  });

  it("lists payment requests", async () => {
    const result = await directory.listPayments({ ownerId: ownerA }, page);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      amount: 100,
      operator: "MTN",
      status: "SUCCESSFUL",
      payerPhone: "+237677777777",
    });
    expect((await directory.listPayments({ ownerId: ownerA, status: "FAILED" }, page)).total).toBe(0);
  });

  it("builds the overview in one go", async () => {
    const overview = await directory.overview(now);
    expect(overview.users.total).toBeGreaterThanOrEqual(2);
    expect(overview.users.newLast7Days).toBeGreaterThanOrEqual(1);
    expect(overview.users.locked).toBeGreaterThanOrEqual(1);
    expect(overview.fiscalYears.BLOCKED).toBeGreaterThanOrEqual(1);
    expect(overview.fiscalYears.CLOSED).toBeGreaterThanOrEqual(1);
    expect(Object.keys(overview.fiscalYears).sort()).toEqual([
      "BLOCKED",
      "CLOSED",
      "EXPORTED",
      "GENERATED",
      "IN_PREPARATION",
      "OPEN",
      "READY",
    ]);
    expect(overview.operations.cancelled).toBeGreaterThanOrEqual(1);
    expect(overview.alerts.openBlocking).toBeGreaterThanOrEqual(1);
    expect(overview.payments.successfulAmount).toBeGreaterThanOrEqual(100);
  });

  it("searches users and businesses together", async () => {
    const result = await directory.search(tag, 5, now);
    expect(result.businesses.map((b) => b.id).sort()).toEqual([bizA, bizB].sort());
    expect((await directory.search(phoneA, 5, now)).users.map((u) => u.id)).toEqual([ownerA]);
  });

  it("lists administrators without any secret", async () => {
    const admins = await directory.listAdmins();
    for (const admin of admins) {
      expect(Object.keys(admin).sort()).toEqual([
        "createdAt",
        "displayName",
        "email",
        "id",
        "role",
        "status",
        "totpConfirmed",
      ]);
    }
  });

  it("serves the consultation routes end to end over the real database", async () => {
    const parts = createAdminPorts();
    seedAdmin(parts, { role: "support", email: "support@example.org" });
    const harness = createTestApp({
      admin: { ...parts.ports, directory },
      operations: new PostgresOperationRepository(pool),
      fiscalYears: new PostgresFiscalYearRepository(pool),
      categories: new PostgresCategoryRepository(pool),
    });
    const token = await signInAdmin({ ...harness, adminParts: parts }, "support@example.org");
    const get = (path: string) => request(harness.app).get(`/v1/admin${path}`).set("Authorization", `Bearer ${token}`);

    const users = await get(`/users?search=${encodeURIComponent(phoneA)}`);
    expect(users.status).toBe(200);
    expect(users.body.items).toMatchObject([{ id: ownerA, status: "LOCKED", businessCount: 1 }]);
    expect(users.body.counts.locked).toBeGreaterThanOrEqual(1);

    const business = await get(`/businesses/${ownerA}/${bizA}`);
    expect(business.status).toBe(200);
    expect(business.body.fiscalYears).toHaveLength(1);
    expect(business.body.openAlerts).toHaveLength(2);
    expect(business.body.currentYearTotals).toMatchObject({ fiscalYearId: yearA, revenue: 30000, purchases: 12000 });

    const sale = await get(`/operations/${ownerA}/${bizA}/sale-${tag}-01`);
    expect(sale.status).toBe(200);
    expect(sale.body.operation).toMatchObject({ type: "SALE", amount: 30000, categoryLabel: expect.any(String) });
    expect((await get(`/operations/${ownerA}/${bizA}/missing-00`)).status).toBe(404);

    const payments = await get("/payments?status=SUCCESSFUL&limit=100");
    expect(JSON.stringify(payments.body)).not.toContain("677777777");
    expect((await get("/overview")).body.users.total).toBeGreaterThanOrEqual(2);
    expect((await get(`/dsf?year=2026&search=${tag}`)).body.items).toHaveLength(1);
  });
});
