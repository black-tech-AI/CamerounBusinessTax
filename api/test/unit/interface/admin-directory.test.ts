import request from "supertest";
import { AdminRole } from "../../../src/domain/admin/admin";
import { seedAdmin, signInAdmin } from "../../support/admin";
import { createTestApp } from "../../support/app";
import { adminDirectoryRoutes } from "../../../src/interface/http/routes/admin-directory";

const OWNER = "00000000-0000-4000-8000-000000000001";

async function setup(role: AdminRole = "support") {
  const h = createTestApp();
  const email = `${role}@example.org`;
  seedAdmin(h.adminParts, { role, email });
  const token = await signInAdmin(h, email);
  const get = (path: string) => request(h.app).get(`/v1/admin${path}`).set("Authorization", `Bearer ${token}`);
  return { ...h, get, token };
}

describe("back-office consultation: access", () => {
  it("refuses every consultation route without a session", async () => {
    const { app } = createTestApp();
    for (const path of [
      "/overview",
      "/users",
      "/businesses",
      "/operations",
      "/dsf",
      "/alerts",
      "/payments",
      "/admins",
    ]) {
      const res = await request(app).get(`/v1/admin${path}`);
      expect(res.status).toBe(401);
    }
  });

  it("lets the three roles read the lists", async () => {
    for (const role of ["super_admin", "support", "fiscaliste"] as const) {
      const h = await setup(role);
      for (const path of ["/overview", "/users", "/businesses", "/fiscal-years", "/dsf", "/operations", "/alerts"]) {
        expect((await h.get(path)).status).toBe(200);
      }
    }
  });

  it("keeps payments to super admin and support, and the administrators list to the super admin", async () => {
    const accountant = await setup("fiscaliste");
    expect((await accountant.get("/payments")).status).toBe(403);
    expect((await accountant.get("/admins")).status).toBe(403);
    const support = await setup("support");
    expect((await support.get("/payments")).status).toBe(200);
    expect((await support.get("/admins")).status).toBe(403);
    const root = await setup("super_admin");
    expect((await root.get("/admins")).status).toBe(200);
  });

  it("is read-only: no route other than GET exists under the consultation paths", async () => {
    const h = await setup("super_admin");
    const paths = [
      "/users",
      `/users/${OWNER}`,
      "/businesses",
      "/operations",
      "/fiscal-years",
      "/dsf",
      "/alerts",
      "/payments",
    ];
    for (const path of paths) {
      for (const method of ["post", "put", "patch", "delete"] as const) {
        const res = await request(h.app)[method](`/v1/admin${path}`).set("Authorization", `Bearer ${h.token}`).send({});
        expect(res.status).toBeGreaterThanOrEqual(400);
      }
    }
  });

  it("declares only GET handlers, plus account and administrator actions, none on business data (structural guarantee, OPS-05)", () => {
    const router = adminDirectoryRoutes({} as never);
    const routes = (
      router as unknown as { stack: { route?: { path: string; methods: Record<string, boolean> } }[] }
    ).stack
      .filter((layer) => layer.route)
      .flatMap((layer) => Object.keys(layer.route!.methods).map((method) => `${method} ${layer.route!.path}`));
    const writes = routes.filter((route) => !route.startsWith("get ")).sort();
    expect(writes).toEqual([
      "patch /admins/:adminId",
      "post /admins",
      "post /admins/:adminId/disable",
      "post /admins/:adminId/enable",
      "post /admins/:adminId/reset-password",
      "post /admins/:adminId/reset-totp",
      "post /users/:userId/lock",
      "post /users/:userId/reactivate",
      "post /users/:userId/suspend",
      "post /users/:userId/unlock",
    ]);
    expect(routes.length).toBeGreaterThan(12);
  });
});

describe("back-office consultation: users", () => {
  it("derives the status from the lock, and returns counters", async () => {
    const h = await setup();
    const active = await h.get("/users");
    expect(active.body.items[0].status).toBe("ACTIVE");
    expect(active.body.counts).toEqual({ all: 1, active: 1, locked: 0, suspended: 0 });
    h.adminParts.directory.lockedUntil = h.ports.clock.now() + 60_000;
    const locked = await h.get("/users");
    expect(locked.body.items[0].status).toBe("LOCKED");
    expect(locked.body.items[0]).not.toHaveProperty("lockedUntil");
  });

  it("never returns secrets or credentials", async () => {
    const h = await setup();
    const body = JSON.stringify((await h.get("/users")).body) + JSON.stringify((await h.get(`/users/${OWNER}`)).body);
    expect(body).not.toMatch(/recovery|password|hash|secret/i);
  });

  it("passes presets and filters to the directory, bounded", async () => {
    const h = await setup();
    await h.get("/users?preset=locked&search=%2B237%20650&limit=10&offset=20&sort=businesses");
    const call = h.adminParts.directory.calls.find((c) => c.method === "listUsers")!;
    expect(call.args[0]).toMatchObject({ status: "LOCKED", search: "+237 650", sort: "businesses" });
    expect(call.args[1]).toEqual({ limit: 10, offset: 20 });
  });

  it("rejects out-of-range pages and unknown filters with INVALID_INPUT", async () => {
    const h = await setup();
    for (const query of [
      "limit=0",
      "limit=101",
      "limit=abc",
      "offset=-1",
      "offset=10001",
      "status=DELETED",
      "sort=phone",
    ]) {
      const res = await h.get(`/users?${query}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_INPUT");
    }
  });

  it("answers 404 for an unknown account and 400 for a malformed id", async () => {
    const h = await setup();
    expect((await h.get("/users/00000000-0000-4000-8000-0000000000ff")).status).toBe(404);
    expect((await h.get("/users/not-a-uuid")).status).toBe(400);
  });

  it("shows the account with its businesses", async () => {
    const h = await setup();
    const res = await h.get(`/users/${OWNER}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: OWNER, phone: "+237650000001", status: "ACTIVE" });
    expect(res.body.businesses).toEqual([]);
  });
});

describe("back-office consultation: other lists", () => {
  it("rejects an inverted period and malformed dates on operations", async () => {
    const h = await setup();
    expect((await h.get("/operations?from=2026-12-31&to=2026-01-01")).body.error.code).toBe("INVALID_PERIOD");
    expect((await h.get("/operations?from=31/12/2026")).status).toBe(400);
    expect((await h.get("/operations?ownerId=x")).status).toBe(400);
  });

  it("adds the system category label to operations and hides customer data", async () => {
    const h = await setup();
    const res = await h.get("/operations?type=SALE&receipt=without");
    expect(res.status).toBe(200);
    expect(res.body.items[0].categoryLabel).toEqual(expect.any(String));
    expect(JSON.stringify(res.body)).not.toMatch(/customer/i);
    const call = h.adminParts.directory.calls.find((c) => c.method === "listOperations")!;
    expect(call.args[0]).toMatchObject({ type: "SALE", receipt: "without" });
  });

  it("masks the payer phone number", async () => {
    const h = await setup();
    const res = await h.get("/payments");
    expect(res.body.items[0].payerPhone).toBe("+237 *** 777");
    expect(JSON.stringify(res.body)).not.toContain("677777777");
  });

  it("returns the DSF banner with the rows", async () => {
    const h = await setup();
    const res = await h.get("/dsf?year=2026");
    expect(res.body.banner).toEqual({ generatedCount: 0, readyOrExportedCount: 0, blockedCount: 0 });
    expect(res.body.year).toBe(2026);
  });

  it("includes resolved alerts only when asked", async () => {
    const h = await setup();
    await h.get("/alerts");
    await h.get("/alerts?includeResolved=true&severity=BLOCKING");
    const calls = h.adminParts.directory.calls.filter((c) => c.method === "listAlerts");
    expect(calls[0].args[0]).toMatchObject({ includeResolved: false });
    expect(calls[1].args[0]).toMatchObject({ includeResolved: true, severity: "BLOCKING" });
  });

  it("requires two characters for the global search", async () => {
    const h = await setup();
    expect((await h.get("/search?q=a")).body.error.code).toBe("SEARCH_TOO_SHORT");
    expect((await h.get("/search")).status).toBe(400);
    expect((await h.get("/search?q=bello")).status).toBe(200);
  });

  it("answers 404 for an unknown business", async () => {
    const h = await setup();
    const res = await h.get(`/businesses/${OWNER}/unknown-business`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("BUSINESS_NOT_FOUND");
  });
});

describe("back-office consultation: audit", () => {
  it("records who was consulted and the search terms, as soon as the response is out", async () => {
    const h = await setup("super_admin");
    await h.get(`/users/${OWNER}`);
    await h.get("/search?q=bello");
    await new Promise((resolve) => setImmediate(resolve));
    const entries = h.adminParts.audit.entries;
    const user = entries.find((e) => e.action === "GET /v1/admin/users/:userId")!;
    expect(user.targetId).toBe(OWNER);
    const search = entries.find((e) => e.action === "GET /v1/admin/search")!;
    expect(search.details).toEqual({ query: { q: "bello" } });
  });
});
