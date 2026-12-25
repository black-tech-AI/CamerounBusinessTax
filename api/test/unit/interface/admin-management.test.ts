import request from "supertest";
import { AdminRole } from "../../../src/domain/admin/admin";
import { ADMIN_PASSWORD, seedAdmin, signInAdmin } from "../../support/admin";
import { createTestApp } from "../../support/app";

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const NEW_PASSWORD = "NouveauMotDePasse12";
const REASON = { reason: "Demande de la direction" };

async function setup(role: AdminRole = "super_admin") {
  const h = createTestApp();
  const actor = seedAdmin(h.adminParts, { role, email: `${role}@example.org` });
  const token = await signInAdmin(h, actor.email);
  const post = (path: string, body: unknown = {}) =>
    request(h.app)
      .post(`/v1/admin${path}`)
      .set(bearer(token))
      .send(body as object);
  const patch = (path: string, body: unknown) =>
    request(h.app)
      .patch(`/v1/admin${path}`)
      .set(bearer(token))
      .send(body as object);
  const create = (overrides: Record<string, unknown> = {}) =>
    post("/admins", {
      email: "Nouveau@Example.org",
      displayName: "Nouvel Admin",
      role: "support",
      password: NEW_PASSWORD,
      ...overrides,
    });
  return { ...h, actor, token, post, patch, create };
}

describe("back-office: creating administrators", () => {
  it("creates an active administrator without authenticator, e-mail lower-cased", async () => {
    const h = await setup();
    const res = await h.create();
    expect(res.status).toBe(201);
    expect(res.body.admin).toMatchObject({
      email: "nouveau@example.org",
      displayName: "Nouvel Admin",
      role: "support",
      status: "ACTIVE",
      totpConfirmed: false,
    });
    expect(JSON.stringify(res.body)).not.toContain(NEW_PASSWORD);
    expect(h.adminParts.identity.passwords.get(res.body.admin.id)).toBe(NEW_PASSWORD);
    const listed = await request(h.app).get("/v1/admin/admins").set(bearer(h.token));
    expect(listed.body.items).toBeDefined();
  });

  it("refuses a taken e-mail, a weak password, a bad e-mail and an unknown role", async () => {
    const h = await setup();
    expect((await h.create()).status).toBe(201);
    const twice = await h.create({ email: "nouveau@example.org" });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe("ADMIN_EMAIL_TAKEN");
    expect((await h.create({ email: h.actor.email })).body.error.code).toBe("ADMIN_EMAIL_TAKEN");
    expect((await h.create({ email: "autre@example.org", password: "court1" })).body.error.code).toBe(
      "WEAK_ADMIN_PASSWORD",
    );
    expect((await h.create({ email: "pas-un-mail" })).body.error.code).toBe("INVALID_EMAIL");
    expect((await h.create({ email: "x@example.org", role: "root" })).status).toBe(400);
    expect((await h.create({ email: "y@example.org", isAdmin: true })).status).toBe(400);
  });

  it("is reserved to super admins", async () => {
    for (const role of ["support", "fiscaliste"] as const) {
      const h = await setup(role);
      expect((await h.create()).status).toBe(403);
    }
  });

  it("never writes the password in the audit log", async () => {
    const h = await setup();
    const created = await h.create();
    await h.post(`/admins/${created.body.admin.id}/reset-password`, { password: NEW_PASSWORD });
    await new Promise((resolve) => setImmediate(resolve));
    expect(JSON.stringify(h.adminParts.audit.entries)).not.toContain(NEW_PASSWORD);
    const line = h.adminParts.audit.entries.find(
      (e) => e.action.includes("POST /v1/admin/admins") && e.statusCode === 201,
    );
    expect(line?.details).toMatchObject({ email: "nouveau@example.org", role: "support" });
    expect(line?.targetId).toBe(created.body.admin.id);
  });

  it("the new administrator can sign in with the password it was given (first step)", async () => {
    const h = await setup();
    await h.create();
    const login = await request(h.app)
      .post("/v1/admin/auth/login")
      .send({ email: "nouveau@example.org", password: NEW_PASSWORD });
    expect(login.status).toBe(200);
  });
});

describe("back-office: role and name", () => {
  it("changes the role, ends that administrator's sessions", async () => {
    const h = await setup();
    const other = seedAdmin(h.adminParts, { role: "support", email: "other@example.org" });
    const otherToken = await signInAdmin(h, other.email);
    const res = await h.patch(`/admins/${other.id}`, { role: "fiscaliste", displayName: "Autre Nom" });
    expect(res.status).toBe(200);
    expect(res.body.admin).toMatchObject({ role: "fiscaliste", displayName: "Autre Nom" });
    expect((await request(h.app).get("/v1/admin/me").set(bearer(otherToken))).status).toBe(401);
  });

  it("a name change alone keeps the sessions", async () => {
    const h = await setup();
    const other = seedAdmin(h.adminParts, { role: "support", email: "other@example.org" });
    const otherToken = await signInAdmin(h, other.email);
    expect((await h.patch(`/admins/${other.id}`, { displayName: "Renommé" })).status).toBe(200);
    expect((await request(h.app).get("/v1/admin/me").set(bearer(otherToken))).status).toBe(200);
  });

  it("refuses to change one's own role, an empty change, an unknown administrator", async () => {
    const h = await setup();
    const self = await h.patch(`/admins/${h.actor.id}`, { role: "support" });
    expect(self.status).toBe(403);
    expect(self.body.error.code).toBe("CANNOT_CHANGE_OWN_ROLE");
    expect((await h.patch(`/admins/${h.actor.id}`, {})).status).toBe(400);
    expect((await h.patch("/admins/00000000-0000-4000-8000-0000000000aa", { role: "support" })).status).toBe(404);
    expect((await h.patch("/admins/pas-un-uuid", { role: "support" })).status).toBe(400);
  });
});

describe("back-office: disable, enable", () => {
  it("disables: sessions end and sign-in is refused; enabling brings it back", async () => {
    const h = await setup();
    const other = seedAdmin(h.adminParts, { role: "support", email: "other@example.org" });
    const otherToken = await signInAdmin(h, other.email);
    const off = await h.post(`/admins/${other.id}/disable`, REASON);
    expect(off.status).toBe(200);
    expect(off.body.admin.status).toBe("DISABLED");
    expect((await request(h.app).get("/v1/admin/me").set(bearer(otherToken))).status).toBe(401);
    const refused = await request(h.app)
      .post("/v1/admin/auth/login")
      .send({ email: other.email, password: ADMIN_PASSWORD });
    expect(refused.status).toBe(401);

    const on = await h.post(`/admins/${other.id}/enable`, REASON);
    expect(on.body.admin.status).toBe("ACTIVE");
    const again = await request(h.app)
      .post("/v1/admin/auth/login")
      .send({ email: other.email, password: ADMIN_PASSWORD });
    expect(again.status).toBe(200);
  });

  it("refuses to disable oneself", async () => {
    const h = await setup();
    const self = await h.post(`/admins/${h.actor.id}/disable`, REASON);
    expect(self.status).toBe(403);
    expect(self.body.error.code).toBe("CANNOT_DISABLE_SELF");
    expect((await h.adminParts.admins.find(h.actor.id))?.status).toBe("ACTIVE");
  });

  it("a disabled administrator cannot act any more", async () => {
    const h = await setup();
    const other = seedAdmin(h.adminParts, { role: "super_admin", email: "other@example.org" });
    const otherToken = await signInAdmin(h, other.email);
    expect((await h.post(`/admins/${other.id}/disable`, REASON)).status).toBe(200);
    const res = await request(h.app)
      .post(`/v1/admin/admins/${h.actor.id}/disable`)
      .set(bearer(otherToken))
      .send(REASON);
    expect(res.status).toBe(401);
  });

  it("requires a reason", async () => {
    const h = await setup();
    const other = seedAdmin(h.adminParts, { role: "support", email: "other@example.org" });
    expect((await h.post(`/admins/${other.id}/disable`, {})).status).toBe(400);
  });
});

describe("back-office: reset authenticator and password", () => {
  it("resets the authenticator: sessions end, next sign-in enrols again", async () => {
    const h = await setup();
    const other = seedAdmin(h.adminParts, { role: "support", email: "other@example.org" });
    const otherToken = await signInAdmin(h, other.email);
    expect((await h.adminParts.admins.find(other.id))?.totpConfirmed).toBe(true);
    const res = await h.post(`/admins/${other.id}/reset-totp`, REASON);
    expect(res.status).toBe(200);
    expect(res.body.admin.totpConfirmed).toBe(false);
    expect((await h.adminParts.admins.find(other.id))?.totpSecretSealed).toBeNull();
    expect((await request(h.app).get("/v1/admin/me").set(bearer(otherToken))).status).toBe(401);
    const login = await request(h.app)
      .post("/v1/admin/auth/login")
      .send({ email: other.email, password: ADMIN_PASSWORD });
    expect(login.status).toBe(200);
  });

  it("resets the password: the new one works, sessions end, failures are cleared", async () => {
    const h = await setup();
    const other = seedAdmin(h.adminParts, { role: "support", email: "other@example.org" });
    const otherToken = await signInAdmin(h, other.email);
    await h.adminParts.admins.update(other.id, (a) => ({ ...a, attempts: { failedAttempts: 4, lockedUntil: null } }));
    const weak = await h.post(`/admins/${other.id}/reset-password`, { password: "court1" });
    expect(weak.body.error.code).toBe("WEAK_ADMIN_PASSWORD");
    const res = await h.post(`/admins/${other.id}/reset-password`, { password: NEW_PASSWORD });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain(NEW_PASSWORD);
    expect((await request(h.app).get("/v1/admin/me").set(bearer(otherToken))).status).toBe(401);
    expect((await h.adminParts.admins.find(other.id))?.attempts.failedAttempts).toBe(0);
    const login = await request(h.app)
      .post("/v1/admin/auth/login")
      .send({ email: other.email, password: NEW_PASSWORD });
    expect(login.status).toBe(200);
  });

  it("cannot be aimed at oneself, nor at an unknown administrator; super admin only", async () => {
    const h = await setup();
    expect((await h.post(`/admins/${h.actor.id}/reset-totp`, REASON)).body.error.code).toBe("CANNOT_RESET_OWN_TOTP");
    expect((await h.post(`/admins/${h.actor.id}/reset-password`, { password: NEW_PASSWORD })).body.error.code).toBe(
      "CANNOT_RESET_OWN_PASSWORD",
    );
    const ghost = "00000000-0000-4000-8000-0000000000bb";
    expect((await h.post(`/admins/${ghost}/reset-totp`, REASON)).status).toBe(404);
    const support = await setup("support");
    expect((await support.post(`/admins/${h.actor.id}/reset-totp`, REASON)).status).toBe(403);
  });
});

describe("administrator management: last super admin (race protection)", () => {
  // Through the API the actor is itself an active super admin, so the rule can only bite when two super admins
  // act on each other at the same moment. It is checked here at the use-case level.
  it("refuses to demote or disable the only active super admin", async () => {
    const h = createTestApp();
    const only = seedAdmin(h.adminParts, { role: "super_admin", email: "only@example.org" });
    const stranger = { ...only, id: "00000000-0000-4000-8000-0000000000cc", email: "gone@example.org" };
    const { AdminSetAdminStatus, AdminUpdateAdmin } =
      await import("../../../src/application/use-cases/admin/management");
    const deps = { admins: h.adminParts.admins, sessions: h.adminParts.sessions };
    await expect(
      new AdminSetAdminStatus(deps).execute({ actor: stranger, adminId: only.id, status: "DISABLED" }),
    ).rejects.toMatchObject({ code: "LAST_SUPER_ADMIN", kind: "conflict" });
    await expect(
      new AdminUpdateAdmin(deps).execute({ actor: stranger, adminId: only.id, role: "support" }),
    ).rejects.toMatchObject({ code: "LAST_SUPER_ADMIN", kind: "conflict" });
    expect((await h.adminParts.admins.find(only.id))?.role).toBe("super_admin");
  });
});
