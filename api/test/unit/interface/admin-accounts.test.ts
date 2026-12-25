import request from "supertest";
import { AdminRole } from "../../../src/domain/admin/admin";
import { InMemoryIdentityProvider, InMemoryLoginHistory } from "../../support/in-memory";
import { seedAdmin, signInAdmin } from "../../support/admin";
import { createTestApp } from "../../support/app";

const PHONE = "650123456";
const PASSWORD = "motdepasse1";
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function setup(role: AdminRole = "support") {
  const h = createTestApp();
  const email = `${role}@example.org`;
  const admin = seedAdmin(h.adminParts, { role, email });
  const adminToken = await signInAdmin(h, email);
  const reg = await request(h.app).post("/v1/auth/register").send({ phone: PHONE, password: PASSWORD });
  const userId = reg.body.user.id as string;
  const userToken = reg.body.session.accessToken as string;
  const act = (action: string, body: unknown = { reason: "Demande du support" }, id = userId) =>
    request(h.app)
      .post(`/v1/admin/users/${id}/${action}`)
      .set(bearer(adminToken))
      .send(body as object);
  const login = (password = PASSWORD, headers: Record<string, string> = {}) =>
    request(h.app).post("/v1/auth/login").set(headers).send({ phone: PHONE, password });
  const identity = h.ports.identity as InMemoryIdentityProvider;
  const history = h.ports.loginHistory as InMemoryLoginHistory;
  return { ...h, admin, adminToken, userId, userToken, act, login, identity, history };
}

describe("back-office: lock and unlock", () => {
  it("locks at once, ends the sessions, and unlocking restores the sign-in", async () => {
    const h = await setup();
    const locked = await h.act("lock");
    expect(locked.status).toBe(200);
    expect(locked.body).toMatchObject({ userId: h.userId, status: "LOCKED", sessionsEnded: true });
    expect(locked.body.lockedUntil).toBeGreaterThan(h.ports.clock.now());
    expect(h.identity.revoked).toContain(h.userId);

    const refused = await h.login();
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe("ACCOUNT_LOCKED");

    const unlocked = await h.act("unlock");
    expect(unlocked.body).toMatchObject({ status: "ACTIVE", lockedUntil: null });
    expect((await h.login()).status).toBe(200);
  });

  it("unlock also clears the failure count of an account locked by wrong passwords", async () => {
    const h = await setup();
    for (let i = 0; i < 5; i += 1) await h.login("mauvais1x");
    expect((await h.login()).status).toBe(429);
    expect((await h.act("unlock")).body.status).toBe("ACTIVE");
    expect((await h.login()).status).toBe(200);
  });

  it("is harmless to unlock an account that is not locked", async () => {
    const h = await setup();
    expect((await h.act("unlock")).body.status).toBe("ACTIVE");
  });
});

describe("back-office: suspend and reactivate", () => {
  it("blocks every call of the entrepreneur at once, even with a token that is still valid", async () => {
    const h = await setup();
    expect((await request(h.app).get("/v1/me").set(bearer(h.userToken))).status).toBe(200);
    const suspended = await h.act("suspend", { reason: "Fraude présumée" });
    expect(suspended.status).toBe(200);
    expect(suspended.body).toMatchObject({ status: "SUSPENDED", lockedUntil: null, sessionsEnded: true });

    // An access token is a signed token valid until it expires: only the check on each call stops it.
    h.identity.revokedNow.delete(h.userId);
    for (const path of ["/v1/me", "/v1/businesses"]) {
      const res = await request(h.app).get(path).set(bearer(h.userToken));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("ACCOUNT_SUSPENDED");
    }
    const write = await request(h.app).post("/v1/businesses").set(bearer(h.userToken)).send({});
    expect(write.status).toBe(403);
    expect(write.body.error.code).toBe("ACCOUNT_SUSPENDED");
  });

  it("refuses the sign-in once the password is right, without revealing anything on a wrong one", async () => {
    const h = await setup();
    await h.act("suspend");
    const right = await h.login();
    expect(right.status).toBe(403);
    expect(right.body.error.code).toBe("ACCOUNT_SUSPENDED");
    expect(right.body).not.toHaveProperty("session");
    expect(JSON.stringify(right.body)).not.toContain("Demande du support"); // the reason stays internal
    const wrong = await h.login("mauvais1x");
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("still lets the person sign out and delete their own account (D40)", async () => {
    const h = await setup();
    await h.act("suspend");
    h.identity.revokedNow.delete(h.userId);
    expect((await request(h.app).post("/v1/auth/logout").set(bearer(h.userToken)).send({})).status).toBe(200);
    h.identity.revokedNow.delete(h.userId);
    const del = await request(h.app).post("/v1/me/delete").set(bearer(h.userToken)).send({ password: PASSWORD });
    expect(del.status).toBe(200);
  });

  it("reactivation gives the account back, and the states cannot be repeated", async () => {
    const h = await setup();
    expect((await h.act("reactivate")).body.error.code).toBe("ACCOUNT_NOT_SUSPENDED");
    expect((await h.act("suspend")).status).toBe(200);
    const again = await h.act("suspend");
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("ACCOUNT_ALREADY_SUSPENDED");
    expect((await h.act("reactivate")).body.status).toBe("ACTIVE");
    const login = await h.login();
    expect(login.status).toBe(200);
    const res = await request(h.app).get("/v1/me").set(bearer(login.body.session.accessToken));
    expect(res.status).toBe(200);
  });

  it("a suspended account that is also locked shows as suspended", async () => {
    const h = await setup();
    await h.act("lock");
    expect((await h.act("suspend")).body.status).toBe("SUSPENDED");
    expect((await h.act("reactivate")).body.status).toBe("LOCKED");
  });

  it("keeps the session end best effort: a failure there does not undo the suspension", async () => {
    const h = await setup();
    h.identity.revokeSessions = async () => {
      throw new Error("identity provider down");
    };
    const res = await h.act("suspend");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "SUSPENDED", sessionsEnded: false });
  });
});

describe("back-office: action rules", () => {
  it("answers 404 for an unknown account and 400 for a malformed id", async () => {
    const h = await setup();
    for (const action of ["lock", "unlock", "suspend", "reactivate"]) {
      const unknown = await h.act(action, { reason: "Test" }, "00000000-0000-4000-8000-0000000000ff");
      expect(unknown.status).toBe(404);
      expect(unknown.body.error.code).toBe("USER_NOT_FOUND");
      expect((await h.act(action, { reason: "Test" }, "not-a-uuid")).status).toBe(400);
    }
  });

  it("requires a reason of 3 to 300 characters and nothing else", async () => {
    const h = await setup();
    for (const body of [
      {},
      { reason: "" },
      { reason: "ab" },
      { reason: "x".repeat(301) },
      { reason: 5 },
      { reason: "Test", extra: 1 },
    ]) {
      const res = await h.act("suspend", body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_INPUT");
    }
    expect((await h.act("suspend", { reason: "x".repeat(300) })).status).toBe(200);
  });

  it("is allowed for super admin and support, refused to the accountant, and needs a session", async () => {
    for (const role of ["super_admin", "support"] as const) {
      const h = await setup(role);
      expect((await h.act("lock")).status).toBe(200);
    }
    const accountant = await setup("fiscaliste");
    for (const action of ["lock", "unlock", "suspend", "reactivate"]) {
      expect((await accountant.act(action)).status).toBe(403);
    }
    expect((await accountant.history.events.length) >= 0).toBe(true);
    const res = await request(accountant.app)
      .post(`/v1/admin/users/${accountant.userId}/suspend`)
      .send({ reason: "Test" });
    expect(res.status).toBe(401);
    expect(await accountant.ports.accounts.suspension(accountant.userId)).toBeNull();
  });

  it("an entrepreneur token cannot reach the actions", async () => {
    const h = await setup();
    const res = await request(h.app)
      .post(`/v1/admin/users/${h.userId}/suspend`)
      .set(bearer(h.userToken))
      .send({ reason: "Test" });
    expect(res.status).toBe(401);
  });

  it("records who did what, to whom and why in the audit log, including refused attempts", async () => {
    const h = await setup("support");
    await h.act("suspend", { reason: "Fraude présumée" });
    await h.act("suspend", { reason: "Encore" });
    await new Promise((resolve) => setImmediate(resolve));
    const lines = h.adminParts.audit.entries.filter((entry) => entry.action === "POST /v1/admin/users/:userId/suspend");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      adminId: h.admin.id,
      adminEmail: "support@example.org",
      targetId: h.userId,
      outcome: "SUCCESS",
      details: { reason: "Fraude présumée" },
    });
    expect(lines[1]).toMatchObject({ outcome: "FAILURE", statusCode: 409 });
    const stored = await h.ports.accounts.suspension(h.userId);
    expect(stored).toMatchObject({ by: h.admin.id, reason: "Fraude présumée" });
  });
});

describe("back-office: statuses in the lists", () => {
  it("shows suspended before locked, and filters on it", async () => {
    const h = await setup();
    h.adminParts.directory.lockedUntil = h.ports.clock.now() + 60_000;
    h.adminParts.directory.suspendedAt = 5;
    const list = await request(h.app).get("/v1/admin/users?preset=suspended").set(bearer(h.adminToken));
    expect(list.body.items[0].status).toBe("SUSPENDED");
    expect(list.body.items[0]).not.toHaveProperty("suspendedAt");
    const call = h.adminParts.directory.calls.find((c) => c.method === "listUsers")!;
    expect(call.args[0]).toMatchObject({ status: "SUSPENDED" });
    const detail = await request(h.app)
      .get(`/v1/admin/users/00000000-0000-4000-8000-000000000001`)
      .set(bearer(h.adminToken));
    expect(detail.body.user).toMatchObject({ status: "SUSPENDED", lockedUntil: null });
    expect(detail.body.user.suspension).toMatchObject({ byEmail: "root@example.org", reason: "Fraude" });
  });
});

describe("sign-in history", () => {
  it("records success, failure, lock and suspension with what the server knows of the request", async () => {
    const h = await setup();
    await h.login(PASSWORD, { "User-Agent": "okhttp/4.12", "X-App-Version": "1.0.3" });
    await h.login("mauvais1x");
    await h.act("lock");
    await h.login();
    await h.act("unlock");
    await h.act("suspend");
    await h.login();
    const results = h.history.events.filter((e) => e.userId === h.userId).map((e) => e.result);
    // The registration itself is not a sign-in attempt.
    expect(results).toEqual(["SUCCESS", "FAILURE", "LOCKED", "SUSPENDED"]);
    expect(h.history.events[0]).toMatchObject({ userAgent: "okhttp/4.12", appVersion: "1.0.3" });
    expect(h.history.events[0].ip).toEqual(expect.any(String));
  });

  it("never records an unknown number (nobody to attach it to)", async () => {
    const h = await setup();
    await request(h.app).post("/v1/auth/login").send({ phone: "699999999", password: PASSWORD });
    expect(h.history.events).toHaveLength(0);
  });

  it("does not stop a sign-in when the history cannot be written", async () => {
    const h = await setup();
    h.history.failNext = true;
    expect((await h.login()).status).toBe(200);
  });

  it("is shown to the three roles, most recent first, and only for an existing account", async () => {
    const h = await setup("fiscaliste");
    const id = "00000000-0000-4000-8000-000000000001"; // the account known to the recording directory
    await h.history.record(id, "FAILURE", { ip: "1.2.3.4" });
    await h.history.record(id, "SUCCESS", { ip: "1.2.3.4", userAgent: "okhttp/4.12", appVersion: "1.0.3" });
    const res = await request(h.app).get(`/v1/admin/users/${id}/login-history`).set(bearer(h.adminToken));
    expect(res.status).toBe(200);
    expect(res.body.items.map((e: { result: string }) => e.result)).toEqual(["SUCCESS", "FAILURE"]);
    expect(res.body.items[0]).toMatchObject({ ip: "1.2.3.4", userAgent: "okhttp/4.12", appVersion: "1.0.3" });
    const unknown = await request(h.app)
      .get("/v1/admin/users/00000000-0000-4000-8000-0000000000ff/login-history")
      .set(bearer(h.adminToken));
    expect(unknown.status).toBe(404);
  });
});
