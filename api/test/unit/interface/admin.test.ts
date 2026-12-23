import request from "supertest";
import { FakeClock } from "../../support/in-memory";
import { ADMIN_PASSWORD, seedAdmin, totpCode } from "../../support/admin";
import { createTestApp } from "../../support/app";
import { buildContainer } from "../../../src/interface/container";
import { createApp } from "../../../src/interface/http/app";
import { AdminRole } from "../../../src/domain/admin/admin";

type Harness = ReturnType<typeof createTestApp>;
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const EMAIL = "root@example.org";
const now = (h: Harness) => h.ports.clock.now();

function setup(role: AdminRole = "super_admin", email = EMAIL) {
  const h = createTestApp();
  const admin = seedAdmin(h.adminParts, { role, email });
  return { ...h, admin };
}

async function login(h: Harness, email = EMAIL, password = ADMIN_PASSWORD) {
  return request(h.app).post("/v1/admin/auth/login").send({ email, password });
}

/** Full sign-in. Enrols the authenticator the first time, then uses it. Returns the active session token. */
async function signIn(h: Harness, email = EMAIL) {
  const first = await login(h, email);
  expect(first.status).toBe(200);
  const pending = first.body.pendingToken as string;
  const admin = await h.adminParts.admins.findByEmail(email);
  let secret: string;
  if (first.body.stage === "TOTP_ENROLMENT_REQUIRED") {
    const enrol = await request(h.app).post("/v1/admin/auth/totp/enrol").set(bearer(pending));
    expect(enrol.status).toBe(200);
    secret = enrol.body.secret;
  } else {
    secret = h.adminParts.ports.box.open(admin!.totpSecretSealed!);
  }
  // Each code can be used once: always move to a step not yet consumed.
  const step = Math.floor(now(h) / 30000) + 1;
  const code = totpCode(secret, step * 30000);
  (h.ports.clock as FakeClock).advance(30000);
  const verify = await request(h.app).post("/v1/admin/auth/totp/verify").set(bearer(pending)).send({ code });
  expect(verify.status).toBe(200);
  return { token: verify.body.sessionToken as string, secret, body: verify.body };
}

describe("back-office: availability", () => {
  it("answers 503 when the portal is not configured", async () => {
    const { app } = createTestApp({ admin: undefined });
    const res = await request(app).post("/v1/admin/auth/login").send({ email: EMAIL, password: "x" });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("ADMIN_DISABLED");
  });
});

describe("back-office: CORS for the web portal", () => {
  const withOrigins = (origins: string[]) => {
    const h = createTestApp();
    return {
      ...h,
      app: createApp({
        container: buildContainer(h.ports),
        tokens: h.ports.tokens,
        adminAllowedOrigins: origins,
        limitPublicRoutes: false,
      }),
    };
  };

  it("answers the preflight of an allowed origin and tags its responses", async () => {
    const { app } = withOrigins(["https://admin.example.org"]);
    const pre = await request(app)
      .options("/v1/admin/auth/login")
      .set("Origin", "https://admin.example.org")
      .set("Access-Control-Request-Method", "POST");
    expect(pre.status).toBe(204);
    expect(pre.headers["access-control-allow-origin"]).toBe("https://admin.example.org");
    expect(pre.headers["access-control-allow-headers"]).toContain("Authorization");
    const res = await request(app).post("/v1/admin/auth/login").set("Origin", "https://admin.example.org").send({});
    expect(res.headers["access-control-allow-origin"]).toBe("https://admin.example.org");
    expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
  });

  it("gives nothing to other origins, and nothing on the mobile API", async () => {
    const { app } = withOrigins(["https://admin.example.org"]);
    const other = await request(app).options("/v1/admin/auth/login").set("Origin", "https://evil.example.org");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
    const mobile = await request(app).post("/v1/auth/login").set("Origin", "https://admin.example.org").send({});
    expect(mobile.headers["access-control-allow-origin"]).toBeUndefined();
    const none = createTestApp();
    const res = await request(none.app)
      .post("/v1/admin/auth/login")
      .set("Origin", "https://admin.example.org")
      .send({});
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("back-office: sign-in", () => {
  it("asks to enrol the authenticator on the first sign-in, then opens a session", async () => {
    const h = setup();
    const first = await login(h);
    expect(first.body.stage).toBe("TOTP_ENROLMENT_REQUIRED");
    expect(first.body.pendingToken).toEqual(expect.any(String));

    const { token, body } = await signIn(setup());
    expect(token).toEqual(expect.any(String));
    expect(body.admin).toMatchObject({ email: EMAIL, role: "super_admin" });
    expect(JSON.stringify(body)).not.toMatch(/totp|secret.*sealed|attempts/i);
  });

  it("gives the same error for an unknown e-mail, a wrong password and a disabled account", async () => {
    const h = setup();
    seedAdmin(h.adminParts, { email: "off@example.org", status: "DISABLED" });
    const responses = await Promise.all([
      login(h, "nobody@example.org"),
      login(h, EMAIL, "wrong-password-1"),
      login(h, "off@example.org"),
      login(h, "not an email"),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("ADMIN_INVALID_CREDENTIALS");
    }
  });

  it("does not give access with the password alone", async () => {
    const h = setup();
    const { body } = await login(h);
    const res = await request(h.app).get("/v1/admin/me").set(bearer(body.pendingToken));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("ADMIN_AUTH_REQUIRED");
  });

  it("requires the code on later sign-ins and refuses a second enrolment", async () => {
    const h = setup();
    const { secret } = await signIn(h);
    const again = await login(h);
    expect(again.body.stage).toBe("TOTP_REQUIRED");
    const enrol = await request(h.app).post("/v1/admin/auth/totp/enrol").set(bearer(again.body.pendingToken));
    expect(enrol.status).toBe(403);
    expect(enrol.body.error.code).toBe("TOTP_ALREADY_ENROLLED");

    const wrong = await request(h.app)
      .post("/v1/admin/auth/totp/verify")
      .set(bearer(again.body.pendingToken))
      .send({ code: "000000" });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe("INVALID_TOTP_CODE");
    expect(secret).toBeTruthy();
  });

  it("accepts a code only once", async () => {
    const h = setup();
    const { secret } = await signIn(h);
    const again = await login(h);
    // The code used by signIn belongs to a step that is already consumed.
    const stale = totpCode(secret, now(h), -1);
    const res = await request(h.app)
      .post("/v1/admin/auth/totp/verify")
      .set(bearer(again.body.pendingToken))
      .send({ code: stale });
    expect(res.status).toBe(401);
    const fresh = await request(h.app)
      .post("/v1/admin/auth/totp/verify")
      .set(bearer(again.body.pendingToken))
      .send({ code: totpCode(secret, now(h), 1) });
    expect(fresh.status).toBe(200);
  });

  it("rejects a malformed code and a verify without enrolment", async () => {
    const h = setup();
    const { body } = await login(h);
    const notEnrolled = await request(h.app)
      .post("/v1/admin/auth/totp/verify")
      .set(bearer(body.pendingToken))
      .send({ code: "123456" });
    expect(notEnrolled.status).toBe(422);
    expect(notEnrolled.body.error.code).toBe("TOTP_NOT_ENROLLED");
    await request(h.app).post("/v1/admin/auth/totp/enrol").set(bearer(body.pendingToken));
    const bad = await request(h.app)
      .post("/v1/admin/auth/totp/verify")
      .set(bearer(body.pendingToken))
      .send({ code: "12ab" });
    expect(bad.body.error.code).toBe("INVALID_TOTP_CODE");
  });

  it("locks the account for 15 minutes after 5 failures, wherever they happen", async () => {
    const h = setup();
    for (let i = 0; i < 4; i += 1) expect((await login(h, EMAIL, "wrong-password-1")).status).toBe(401);
    const fifth = await login(h, EMAIL, "wrong-password-1");
    expect(fifth.status).toBe(429);
    expect(fifth.headers["retry-after"]).toBeDefined();
    // Even the right password is refused while locked.
    expect((await login(h)).status).toBe(429);
    (h.ports.clock as FakeClock).advance(16 * 60 * 1000);
    expect((await login(h)).status).toBe(200);
  });

  it("a stolen password cannot reset the counter to retry codes forever", async () => {
    const h = setup();
    await signIn(h);
    let lockedAt = 0;
    for (let i = 0; i < 6 && lockedAt === 0; i += 1) {
      const attempt = await login(h);
      if (attempt.status === 429) {
        lockedAt = i + 1;
        break;
      }
      await request(h.app)
        .post("/v1/admin/auth/totp/verify")
        .set(bearer(attempt.body.pendingToken))
        .send({ code: "000000" });
    }
    expect(lockedAt).toBeGreaterThan(0);
    expect(lockedAt).toBeLessThanOrEqual(4);
  });
});

describe("back-office: session", () => {
  it("serves /me and /health to a signed-in admin, and refuses anonymous calls", async () => {
    const h = setup("support");
    const { token } = await signIn(h);
    const me = await request(h.app).get("/v1/admin/me").set(bearer(token));
    expect(me.body.admin).toMatchObject({ email: EMAIL, role: "support" });
    const health = await request(h.app).get("/v1/admin/health").set(bearer(token));
    expect(health.body).toEqual({ status: "ok", role: "support" });
    expect((await request(h.app).get("/v1/admin/me")).status).toBe(401);
    expect((await request(h.app).get("/v1/admin/me").set(bearer("garbage"))).status).toBe(401);
  });

  it("expires after 30 minutes without use, and after 8 hours in all cases", async () => {
    const h = setup();
    const { token } = await signIn(h);
    (h.ports.clock as FakeClock).advance(31 * 60 * 1000);
    expect((await request(h.app).get("/v1/admin/me").set(bearer(token))).status).toBe(401);

    const h2 = setup();
    const second = await signIn(h2);
    for (let i = 0; i < 16; i += 1) {
      (h2.ports.clock as FakeClock).advance(29 * 60 * 1000);
      expect((await request(h2.app).get("/v1/admin/me").set(bearer(second.token))).status).toBe(200);
    }
    (h2.ports.clock as FakeClock).advance(29 * 60 * 1000);
    expect((await request(h2.app).get("/v1/admin/me").set(bearer(second.token))).status).toBe(401);
  });

  it("logout ends the session", async () => {
    const h = setup();
    const { token } = await signIn(h);
    expect((await request(h.app).post("/v1/admin/auth/logout").set(bearer(token))).status).toBe(200);
    expect((await request(h.app).get("/v1/admin/me").set(bearer(token))).status).toBe(401);
  });

  it("stops working as soon as the account is disabled", async () => {
    const h = setup();
    const { token } = await signIn(h);
    await h.adminParts.admins.update(h.admin.id, (a) => ({ ...a, status: "DISABLED" }));
    expect((await request(h.app).get("/v1/admin/me").set(bearer(token))).status).toBe(401);
  });

  it("an admin session is useless on the entrepreneurs' API", async () => {
    const h = setup();
    const { token } = await signIn(h);
    const res = await request(h.app).get("/v1/businesses").set(bearer(token));
    expect(res.status).toBe(401);
  });

  it("an entrepreneur token is useless on the back-office", async () => {
    const h = setup();
    const reg = await request(h.app).post("/v1/auth/register").send({ phone: "650123456", password: "motdepasse1" });
    const res = await request(h.app).get("/v1/admin/me").set(bearer(reg.body.session.accessToken));
    expect(res.status).toBe(401);
  });
});

describe("back-office: password", () => {
  it("changes the password, ends the other sessions and keeps the current one", async () => {
    const h = setup();
    const a = await signIn(h);
    const b = await signIn(h);
    const newPassword = "NouveauMotDePasse34";
    const weak = await request(h.app)
      .post("/v1/admin/me/password")
      .set(bearer(a.token))
      .send({ currentPassword: ADMIN_PASSWORD, newPassword: "short1" });
    expect(weak.body.error.code).toBe("WEAK_ADMIN_PASSWORD");
    const wrong = await request(h.app)
      .post("/v1/admin/me/password")
      .set(bearer(a.token))
      .send({ currentPassword: "not-the-one-1", newPassword });
    expect(wrong.status).toBe(401);
    const same = await request(h.app)
      .post("/v1/admin/me/password")
      .set(bearer(a.token))
      .send({ currentPassword: ADMIN_PASSWORD, newPassword: ADMIN_PASSWORD });
    expect(same.body.error.code).toBe("PASSWORD_UNCHANGED");
    const ok = await request(h.app)
      .post("/v1/admin/me/password")
      .set(bearer(a.token))
      .send({ currentPassword: ADMIN_PASSWORD, newPassword });
    expect(ok.status).toBe(200);

    expect((await request(h.app).get("/v1/admin/me").set(bearer(a.token))).status).toBe(200);
    expect((await request(h.app).get("/v1/admin/me").set(bearer(b.token))).status).toBe(401);
    expect((await login(h, EMAIL, ADMIN_PASSWORD)).status).toBe(401);
    expect((await login(h, EMAIL, newPassword)).status).toBe(200);
  });
});

describe("back-office: audit journal", () => {
  it("is readable by the Super admin only", async () => {
    const support = setup("support");
    const s = await signIn(support);
    const denied = await request(support.app).get("/v1/admin/audit-log").set(bearer(s.token));
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("ADMIN_FORBIDDEN");

    const boss = setup("super_admin");
    const b = await signIn(boss);
    const res = await request(boss.app).get("/v1/admin/audit-log?limit=2").set(bearer(b.token));
    expect(res.status).toBe(200);
    expect(res.body.entries).toHaveLength(2);
    expect(res.body.nextBeforeId).toEqual(expect.any(Number));
    const next = await request(boss.app)
      .get(`/v1/admin/audit-log?limit=50&beforeId=${res.body.nextBeforeId}`)
      .set(bearer(b.token));
    expect(next.body.entries.every((e: { id: number }) => e.id < res.body.nextBeforeId)).toBe(true);
    expect((await request(boss.app).get("/v1/admin/audit-log?limit=500").set(bearer(b.token))).status).toBe(400);
  });

  it("records sign-ins, failures and every authenticated call", async () => {
    const h = setup();
    await login(h, EMAIL, "wrong-password-1");
    const { token } = await signIn(h);
    await request(h.app).get("/v1/admin/me").set(bearer(token));
    await request(h.app).get("/v1/admin/audit-log").set(bearer(token));
    await new Promise((resolve) => setImmediate(resolve));
    const actions = h.adminParts.audit.entries.map((e) => `${e.action}:${e.outcome}`);
    expect(actions).toEqual(
      expect.arrayContaining([
        "ADMIN_LOGIN_PASSWORD:FAILURE",
        "ADMIN_LOGIN_PASSWORD:SUCCESS",
        "ADMIN_LOGIN_TOTP:SUCCESS",
        "GET /v1/admin/me:SUCCESS",
        "GET /v1/admin/audit-log:SUCCESS",
      ]),
    );
    const serialized = JSON.stringify(h.adminParts.audit.entries);
    expect(serialized).not.toContain(ADMIN_PASSWORD);
    expect(serialized).not.toContain(token);
  });

  it("records refused calls too", async () => {
    const h = setup("support");
    const { token } = await signIn(h);
    await request(h.app).get("/v1/admin/audit-log").set(bearer(token));
    await new Promise((resolve) => setImmediate(resolve));
    const refused = h.adminParts.audit.entries.find((e) => e.action === "GET /v1/admin/audit-log");
    expect(refused).toMatchObject({ outcome: "FAILURE", statusCode: 403 });
  });
});
