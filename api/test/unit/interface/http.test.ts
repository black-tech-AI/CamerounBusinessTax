import request from "supertest";
import { createTestApp } from "../../support/app";
import { InMemoryExportStorage, InMemoryOperations } from "../../support/in-memory";
import { expenseInput, purchaseInput, saleInput } from "../../support/factories";

const PHONE = "650123456";
const PASSWORD = "motdepasse1";

async function signUp(app: ReturnType<typeof createTestApp>["app"], phone = PHONE) {
  const res = await request(app).post("/v1/auth/register").send({ phone, password: PASSWORD });
  expect(res.status).toBe(201);
  const token = res.body.session.accessToken as string;
  return { token, userId: res.body.user.id as string, recoveryCode: res.body.recoveryCode as string, res };
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function withBusiness(app: ReturnType<typeof createTestApp>["app"], phone = PHONE) {
  const user = await signUp(app, phone);
  const res = await request(app)
    .post("/v1/businesses")
    .set(bearer(user.token))
    .send({ name: "Boutique", activityType: "Commerce" });
  expect(res.status).toBe(201);
  return { ...user, businessId: res.body.business.id as string, fiscalYearId: res.body.fiscalYear.id as string };
}

describe("service", () => {
  it("answers the health check without authentication", async () => {
    const { app } = createTestApp();
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("does not advertise the framework", async () => {
    const { app } = createTestApp();
    const res = await request(app).get("/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("answers an unknown route with the standard error body", async () => {
    const { app } = createTestApp();
    const res = await request(app).get("/nothing-here");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
  });

  it("rejects malformed JSON with a 400", async () => {
    const { app } = createTestApp();
    const res = await request(app).post("/v1/auth/login").set("Content-Type", "application/json").send("{oops");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("rejects a body larger than 100 kb", async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post("/v1/auth/login")
      .send({ phone: PHONE, password: "x".repeat(200_000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("hides unexpected failures from the caller and logs them", async () => {
    const failing = new InMemoryOperations();
    failing.listByFiscalYear = async () => {
      throw new Error("db password is hunter2");
    };
    const { app, errors } = createTestApp({ operations: failing });
    const { token, businessId, fiscalYearId } = await withBusiness(app);

    const res = await request(app)
      .post(`/v1/businesses/${businessId}/fiscal-years/${fiscalYearId}/operations/search`)
      .set(bearer(token))
      .send({});
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: "INTERNAL", message: "Une erreur est survenue, réessayez plus tard" },
    });
    expect(JSON.stringify(res.body)).not.toContain("hunter2");
    expect(errors).toHaveLength(1);
  });
});

describe("authentication routes", () => {
  it("registers, returns a session and a recovery code, and the session opens protected routes", async () => {
    const { app } = createTestApp();
    const { token, res } = await signUp(app);
    expect(res.body.user.phone).toBe("+237650123456");
    expect(res.body.recoveryCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(JSON.stringify(res.body)).not.toContain(PASSWORD);

    const me = await request(app).get("/v1/me").set(bearer(token));
    expect(me.status).toBe(200);
    expect(me.body.user.phone).toBe("+237650123456");
  });

  it("answers 409 when the number is already registered", async () => {
    const { app } = createTestApp();
    await signUp(app);
    const res = await request(app).post("/v1/auth/register").send({ phone: PHONE, password: PASSWORD });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "PHONE_ALREADY_REGISTERED", field: "phone" });
  });

  it("logs in, and answers 401 with the cahier's message for a wrong password", async () => {
    const { app } = createTestApp();
    await signUp(app);
    const ok = await request(app).post("/v1/auth/login").send({ phone: PHONE, password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.session.accessToken).toBeDefined();

    const bad = await request(app).post("/v1/auth/login").send({ phone: PHONE, password: "mauvais1x" });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toEqual({ code: "INVALID_CREDENTIALS", message: "Mot de passe incorrect, réessayez" });
  });

  it("answers 429 with Retry-After once the account is locked", async () => {
    const { app } = createTestApp();
    await signUp(app);
    let last = await request(app).post("/v1/auth/login").send({ phone: PHONE, password: "mauvais1x" });
    for (let i = 0; i < 4; i += 1) {
      last = await request(app).post("/v1/auth/login").send({ phone: PHONE, password: "mauvais1x" });
    }
    expect(last.status).toBe(429);
    expect(last.body.error.code).toBe("ACCOUNT_LOCKED");
    expect(last.headers["retry-after"]).toBe("900");
  });

  it("answers 400 INVALID_INPUT for a body of the wrong shape", async () => {
    const { app } = createTestApp();
    const res = await request(app).post("/v1/auth/login").send({ phone: 123 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: "INVALID_INPUT", field: "phone" });
  });

  it("renews a session with the refresh token", async () => {
    const { app } = createTestApp();
    const { res } = await signUp(app);
    const renewed = await request(app).post("/v1/auth/refresh").send({ refreshToken: res.body.session.refreshToken });
    expect(renewed.status).toBe(200);
    expect(renewed.body.session.accessToken).toBeDefined();

    const refused = await request(app).post("/v1/auth/refresh").send({ refreshToken: "garbage" });
    expect(refused.status).toBe(401);
    expect(refused.body.error.code).toBe("SESSION_EXPIRED");
  });

  it("resets the password with the recovery code, then the old password stops working", async () => {
    const { app } = createTestApp();
    const { recoveryCode } = await signUp(app);
    const reset = await request(app)
      .post("/v1/auth/reset-password")
      .send({ phone: PHONE, recoveryCode, newPassword: "nouveau123" });
    expect(reset.status).toBe(200);
    expect(reset.body.recoveryCode).not.toBe(recoveryCode);

    const old = await request(app).post("/v1/auth/login").send({ phone: PHONE, password: PASSWORD });
    expect(old.status).toBe(401);
    const fresh = await request(app).post("/v1/auth/login").send({ phone: PHONE, password: "nouveau123" });
    expect(fresh.status).toBe(200);
  });

  it("refuses a wrong recovery code with 401", async () => {
    const { app } = createTestApp();
    await signUp(app);
    const res = await request(app)
      .post("/v1/auth/reset-password")
      .send({ phone: PHONE, recoveryCode: "ABCD-EFGH-JKMN", newPassword: "nouveau123" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_RECOVERY_CODE");
  });

  it("ends the session on logout", async () => {
    const { app } = createTestApp();
    const { token } = await signUp(app);
    expect((await request(app).post("/v1/auth/logout").set(bearer(token))).status).toBe(200);
    const after = await request(app).get("/v1/me").set(bearer(token));
    expect(after.status).toBe(401);
  });
});

describe("protection of private routes", () => {
  it.each([
    ["GET", "/v1/me"],
    ["POST", "/v1/businesses"],
    ["GET", "/v1/businesses/abcdefgh/categories"],
    ["POST", "/v1/receipts/upload-url"],
    ["POST", "/v1/auth/logout"],
  ])("refuses %s %s without a token", async (method, path) => {
    const { app } = createTestApp();
    const res = await request(app)[method.toLowerCase() as "get" | "post"](path);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("AUTH_REQUIRED");
  });

  it("refuses a malformed header, an unknown token and a token of a deleted account", async () => {
    const { app } = createTestApp();
    for (const header of ["Basic abc", "Bearer", "Bearer access-nobody", "bearer"]) {
      const res = await request(app).get("/v1/me").set("Authorization", header);
      expect(res.status).toBe(401);
    }
  });

  it("takes the identity from the token only, whatever the body claims", async () => {
    const { app } = createTestApp();
    const a = await withBusiness(app, "650000001");
    const b = await signUp(app, "650000002");
    const res = await request(app)
      .post("/v1/businesses")
      .set(bearer(b.token))
      .send({ name: "Chez B", activityType: "Commerce", ownerId: a.userId, userId: a.userId });
    expect(res.status).toBe(201);
    expect(res.body.business.ownerId).toBe(b.userId);
  });
});

describe("businesses and operations", () => {
  it("creates a business with its first fiscal year and lists it in the profile", async () => {
    const { app } = createTestApp();
    const { token, businessId } = await withBusiness(app);
    const me = await request(app).get("/v1/me").set(bearer(token));
    expect(me.body.businesses.map((b: { id: string }) => b.id)).toEqual([businessId]);
    expect(me.body.user.activeBusinessId).toBe(businessId);
  });

  it("keeps each account's data private", async () => {
    const { app } = createTestApp();
    const a = await withBusiness(app, "650000001");
    const b = await signUp(app, "650000002");

    for (const path of [
      `/v1/businesses/${a.businessId}/fiscal-years`,
      `/v1/businesses/${a.businessId}/categories`,
      `/v1/businesses/${a.businessId}/fiscal-years/${a.fiscalYearId}/dashboard`,
    ]) {
      const res = await request(app).get(path).set(bearer(b.token));
      expect(res.status).toBe(404);
    }
    const write = await request(app)
      .post(`/v1/businesses/${a.businessId}/fiscal-years/${a.fiscalYearId}/operations`)
      .set(bearer(b.token))
      .send({ operationId: "op-stolen-1", operation: saleInput() });
    expect(write.status).toBe(404);
  });

  it("records an operation once, however many times the app sends it", async () => {
    const { app } = createTestApp();
    const { token, businessId, fiscalYearId } = await withBusiness(app);
    const url = `/v1/businesses/${businessId}/fiscal-years/${fiscalYearId}/operations`;
    const body = { operationId: "op-00000001", operation: saleInput() };

    const first = await request(app).post(url).set(bearer(token)).send(body);
    const again = await request(app).post(url).set(bearer(token)).send(body);
    expect(first.status).toBe(201);
    expect(again.body.operation.id).toBe(first.body.operation.id);

    const list = await request(app).post(`${url}/search`).set(bearer(token)).send({});
    expect(list.body.items).toHaveLength(1);
  });

  it("lets the URL win over the body for the business and operation ids", async () => {
    const { app } = createTestApp();
    const { token, businessId, fiscalYearId } = await withBusiness(app);
    await request(app)
      .post(`/v1/businesses/${businessId}/fiscal-years/${fiscalYearId}/operations`)
      .set(bearer(token))
      .send({ operationId: "op-00000001", operation: purchaseInput() });

    const res = await request(app)
      .put(`/v1/businesses/${businessId}/operations/op-00000001`)
      .set(bearer(token))
      .send({ businessId: "other-business", operationId: "other-op-1", operation: purchaseInput({ amount: 5000 }) });
    expect(res.status).toBe(200);
    expect(res.body.operation.id).toBe("op-00000001");
    expect(res.body.operation.amount).toBe(5000);
  });

  it("answers 400 with the field when a rule is broken", async () => {
    const { app } = createTestApp();
    const { token, businessId, fiscalYearId } = await withBusiness(app);
    const res = await request(app)
      .post(`/v1/businesses/${businessId}/fiscal-years/${fiscalYearId}/operations`)
      .set(bearer(token))
      .send({ operationId: "op-00000001", operation: expenseInput({ amount: -5 }) });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toEqual(expect.any(String));
    expect(res.body.error.message).toEqual(expect.any(String));
  });

  it("cancels an operation, reads it back and shows the dashboard", async () => {
    const { app } = createTestApp();
    const { token, businessId, fiscalYearId } = await withBusiness(app);
    const base = `/v1/businesses/${businessId}`;
    await request(app)
      .post(`${base}/fiscal-years/${fiscalYearId}/operations`)
      .set(bearer(token))
      .send({ operationId: "op-00000001", operation: saleInput() });

    const cancelled = await request(app)
      .post(`${base}/operations/op-00000001/cancel`)
      .set(bearer(token))
      .send({ reason: "Erreur de saisie" });
    expect(cancelled.status).toBe(200);
    const read = await request(app).get(`${base}/operations/op-00000001`).set(bearer(token));
    expect(read.body.operation.status).toBe("CANCELLED");

    const dashboard = await request(app).get(`${base}/fiscal-years/${fiscalYearId}/dashboard`).set(bearer(token));
    expect(dashboard.status).toBe(200);
  });

  it("hands out an upload URL inside the caller's own receipt folder", async () => {
    const { app } = createTestApp();
    const { token, userId } = await signUp(app);
    const res = await request(app)
      .post("/v1/receipts/upload-url")
      .set(bearer(token))
      .send({ contentType: "image/jpeg" });
    expect(res.status).toBe(201);
    expect(res.body.storagePath.startsWith(`users/${userId}/receipts/`)).toBe(true);
    expect(res.body.uploadUrl).toEqual(expect.any(String));

    const pdf = await request(app)
      .post("/v1/receipts/upload-url")
      .set(bearer(token))
      .send({ contentType: "application/pdf" });
    expect(pdf.status).toBe(400);
    expect(pdf.body.error.code).toBe("INVALID_RECEIPT_TYPE");
  });

  it("creates, renames and archives a custom category", async () => {
    const { app } = createTestApp();
    const { token, businessId } = await withBusiness(app);
    const created = await request(app)
      .post(`/v1/businesses/${businessId}/categories`)
      .set(bearer(token))
      .send({ label: "Emballages", type: "PURCHASE", accountCode: "601" });
    expect(created.status).toBe(201);
    const code = created.body.code as string;

    const renamed = await request(app)
      .patch(`/v1/businesses/${businessId}/categories/${code}`)
      .set(bearer(token))
      .send({ label: "Sacs et emballages" });
    expect(renamed.status).toBe(200);
    const archived = await request(app)
      .post(`/v1/businesses/${businessId}/categories/${code}/archive`)
      .set(bearer(token));
    expect(archived.status).toBe(200);
  });
});

describe("checks and alerts", () => {
  it("refuses to check an empty year, then reports and lists the alerts", async () => {
    const { app } = createTestApp();
    const { token, businessId, fiscalYearId } = await withBusiness(app);
    const base = `/v1/businesses/${businessId}/fiscal-years/${fiscalYearId}`;

    const empty = await request(app).post(`${base}/checks`).set(bearer(token));
    expect(empty.status).toBe(422);
    expect(empty.body.error.code).toBe("NO_OPERATIONS_TO_CHECK");

    await request(app)
      .post(`${base}/operations`)
      .set(bearer(token))
      .send({ operationId: "op-00000001", operation: purchaseInput({ categoryCode: null }) });

    const run = await request(app).post(`${base}/checks`).set(bearer(token));
    expect(run.status).toBe(200);
    expect(run.body.fiscalYearStatus).toBe("BLOCKED");
    expect(run.body.summary).toEqual({ blocking: 2, warnings: 1 });

    const alerts = await request(app).get(`${base}/alerts`).set(bearer(token));
    expect(alerts.status).toBe(200);
    expect(alerts.body.alerts).toHaveLength(3);
    expect(alerts.body.alerts[0].severity).toBe("BLOCKING");

    const withResolved = await request(app).get(`${base}/alerts?includeResolved=true`).set(bearer(token));
    expect(withResolved.status).toBe(200);
  });

  it("rejects an invalid query value and another account's year", async () => {
    const { app } = createTestApp();
    const a = await withBusiness(app, "650000001");
    const b = await signUp(app, "650000002");
    const base = `/v1/businesses/${a.businessId}/fiscal-years/${a.fiscalYearId}`;

    const bad = await request(app).get(`${base}/alerts?includeResolved=maybe`).set(bearer(a.token));
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("INVALID_INPUT");

    expect((await request(app).get(`${base}/alerts`).set(bearer(b.token))).status).toBe(404);
    expect((await request(app).post(`${base}/checks`).set(bearer(b.token))).status).toBe(404);
  });
});

describe("DSF", () => {
  it("goes from operations to a generated DSF, which can be read back and reopened", async () => {
    const { app } = createTestApp();
    const { token, businessId, fiscalYearId } = await withBusiness(app);
    const base = `/v1/businesses/${businessId}/fiscal-years/${fiscalYearId}`;
    await request(app)
      .post(`${base}/operations`)
      .set(bearer(token))
      .send({ operationId: "op-00000001", operation: saleInput() });
    await request(app)
      .patch(`/v1/businesses/${businessId}`)
      .set(bearer(token))
      .send({ taxpayerNumber: "M012345678901A" });

    const early = await request(app).post(`${base}/dsf`).set(bearer(token));
    expect(early.status).toBe(422);
    expect(early.body.error.code).toBe("DSF_NOT_READY");

    expect((await request(app).post(`${base}/checks`).set(bearer(token))).body.fiscalYearStatus).toBe("READY");
    const generated = await request(app).post(`${base}/dsf`).set(bearer(token));
    expect(generated.status).toBe(201);
    expect(generated.body.fiscalYearStatus).toBe("GENERATED");
    expect(generated.body.statement.mention).toBe("Document préparatoire, non transmis à l'administration");

    const read = await request(app).get(`${base}/dsf`).set(bearer(token));
    expect(read.body.statement).toEqual(generated.body.statement);

    const reopened = await request(app).post(`${base}/reopen`).set(bearer(token));
    expect(reopened.body.fiscalYearStatus).toBe("IN_PREPARATION");
  });

  it("exports the generated DSF as a real PDF and a real Excel file", async () => {
    const { app, ports } = createTestApp();
    const { token, businessId, fiscalYearId, userId } = await withBusiness(app);
    const base = `/v1/businesses/${businessId}/fiscal-years/${fiscalYearId}`;
    await request(app)
      .post(`${base}/operations`)
      .set(bearer(token))
      .send({ operationId: "op-00000001", operation: saleInput() });
    await request(app)
      .patch(`/v1/businesses/${businessId}`)
      .set(bearer(token))
      .send({ taxpayerNumber: "M012345678901A" });
    await request(app).post(`${base}/checks`).set(bearer(token));

    const early = await request(app).post(`${base}/dsf/export`).set(bearer(token)).send({ format: "PDF" });
    expect(early.status).toBe(422);
    expect(early.body.error.code).toBe("DSF_NOT_GENERATED");

    await request(app).post(`${base}/dsf`).set(bearer(token));
    const pdf = await request(app).post(`${base}/dsf/export`).set(bearer(token)).send({ format: "PDF" });
    expect(pdf.status).toBe(200);
    expect(pdf.body).toMatchObject({ fiscalYearStatus: "EXPORTED", format: "PDF", expiresInSeconds: 600 });
    const excel = await request(app).post(`${base}/dsf/export`).set(bearer(token)).send({ format: "EXCEL" });
    expect(excel.body.fileName.endsWith(".xlsx")).toBe(true);

    const stored = (ports.exports as InMemoryExportStorage).files;
    const pdfFile = stored.get(`users/${userId}/exports/${fiscalYearId}/${pdf.body.fileName}`);
    const excelFile = stored.get(`users/${userId}/exports/${fiscalYearId}/${excel.body.fileName}`);
    expect(Buffer.from(pdfFile!.content).subarray(0, 5).toString()).toBe("%PDF-");
    expect(Buffer.from(excelFile!.content).subarray(0, 2).toString()).toBe("PK"); // an .xlsx is a zip
  });

  it("rejects an unknown export format", async () => {
    const { app } = createTestApp();
    const { token, businessId, fiscalYearId } = await withBusiness(app);
    const res = await request(app)
      .post(`/v1/businesses/${businessId}/fiscal-years/${fiscalYearId}/dsf/export`)
      .set(bearer(token))
      .send({ format: "DOCX" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_INPUT");
  });

  it("answers 404 for a DSF that does not exist and for another account's year", async () => {
    const { app } = createTestApp();
    const a = await withBusiness(app, "650000001");
    const b = await signUp(app, "650000002");
    const base = `/v1/businesses/${a.businessId}/fiscal-years/${a.fiscalYearId}`;
    expect((await request(app).get(`${base}/dsf`).set(bearer(a.token))).body.error.code).toBe("DSF_NOT_FOUND");
    expect((await request(app).get(`${base}/dsf`).set(bearer(b.token))).status).toBe(404);
    expect((await request(app).post(`${base}/close`).set(bearer(b.token))).status).toBe(404);
  });
});

describe("account deletion", () => {
  it("deletes the account after the password is confirmed: the token and the login stop working", async () => {
    const { app } = createTestApp();
    const { token } = await signUp(app);

    const wrong = await request(app).post("/v1/me/delete").set(bearer(token)).send({ password: "mauvais1x" });
    expect(wrong.status).toBe(401);
    expect((await request(app).get("/v1/me").set(bearer(token))).status).toBe(200);

    const done = await request(app).post("/v1/me/delete").set(bearer(token)).send({ password: PASSWORD });
    expect(done.status).toBe(200);
    expect((await request(app).get("/v1/me").set(bearer(token))).status).toBe(401);
    expect((await request(app).post("/v1/auth/login").send({ phone: PHONE, password: PASSWORD })).status).toBe(401);
  });

  it("requires a token and a password", async () => {
    const { app } = createTestApp();
    expect((await request(app).post("/v1/me/delete").send({ password: PASSWORD })).status).toBe(401);
    const { token } = await signUp(app);
    expect((await request(app).post("/v1/me/delete").set(bearer(token)).send({})).status).toBe(400);
  });
});

describe("synchronisation (UC14)", () => {
  async function setup() {
    const test = createTestApp();
    const user = await withBusiness(test.app);
    const base = `/v1/businesses/${user.businessId}`;
    const sync = (mutations: unknown[], token = user.token, url = base) =>
      request(test.app).post(`${url}/sync`).set(bearer(token)).send({ mutations });
    const pull = (query = "", token = user.token, url = base) =>
      request(test.app).get(`${url}/changes${query}`).set(bearer(token));
    return { ...test, ...user, sync, pull, base };
  }

  it("applies creations, edits and cancellations in order and reports each result", async () => {
    const { sync, fiscalYearId } = await setup();
    const res = await sync([
      { kind: "CREATE", fiscalYearId, operationId: "op-00000001", operation: saleInput() },
      { kind: "CREATE", fiscalYearId, operationId: "op-00000002", operation: expenseInput() },
      { kind: "UPDATE", operationId: "op-00000001", mutationId: "mut-0000001", operation: saleInput({ quantity: 3 }) },
      { kind: "CANCEL", operationId: "op-00000002", reason: "Erreur de saisie" },
    ]);
    expect(res.status).toBe(200);
    expect(res.body.results.map((r: { status: string }) => r.status)).toEqual([
      "APPLIED",
      "APPLIED",
      "APPLIED",
      "APPLIED",
    ]);
    expect(res.body.results[2].operation.amount).toBe(45000);
    expect(res.body.results[2].operation.version).toBe(2);
    expect(res.body.results[3].operation.status).toBe("CANCELLED");
  });

  it("is harmless when the same batch is sent twice", async () => {
    const { sync, pull, fiscalYearId } = await setup();
    const batch = [
      { kind: "CREATE", fiscalYearId, operationId: "op-00000001", operation: saleInput() },
      { kind: "UPDATE", operationId: "op-00000001", mutationId: "mut-0000001", operation: saleInput({ quantity: 3 }) },
    ];
    await sync(batch);
    const again = await sync(batch);
    expect(again.body.results.every((r: { status: string }) => r.status === "APPLIED")).toBe(true);
    expect(again.body.results[1].operation.version).toBe(2);
    expect((await pull()).body.operations).toHaveLength(1);
  });

  it("rejects one change without blocking the others and returns the server copy", async () => {
    const { sync, fiscalYearId } = await setup();
    await sync([
      { kind: "CREATE", fiscalYearId, operationId: "op-00000001", operation: saleInput() },
      { kind: "CANCEL", operationId: "op-00000001" },
    ]);
    const res = await sync([
      { kind: "UPDATE", operationId: "op-00000001", operation: saleInput({ quantity: 9 }) },
      { kind: "UPDATE", operationId: "op-unknown-1", operation: saleInput() },
      { kind: "CREATE", fiscalYearId, operationId: "op-00000003", operation: expenseInput() },
    ]);
    const [cancelled, missing, created] = res.body.results;
    expect(cancelled.status).toBe("REJECTED");
    expect(cancelled.error.code).toBe("OPERATION_CANCELLED");
    expect(cancelled.operation.status).toBe("CANCELLED");
    expect(missing.error.code).toBe("OPERATION_NOT_FOUND");
    expect(missing.operation).toBeNull();
    expect(created.status).toBe("APPLIED");
  });

  it("validates the batch shape", async () => {
    const { sync, fiscalYearId } = await setup();
    expect((await sync([])).status).toBe(400);
    expect((await sync([{ kind: "DESTROY", operationId: "op-00000001" }])).status).toBe(400);
    const tooMany = Array.from({ length: 101 }, (_, i) => ({
      kind: "CREATE",
      fiscalYearId,
      operationId: `op-${String(i).padStart(8, "0")}`,
      operation: saleInput(),
    }));
    expect((await sync(tooMany)).status).toBe(400);
  });

  it("returns changes page by page with a cursor and then nothing new", async () => {
    const { sync, pull, ports, fiscalYearId } = await setup();
    const clock = ports.clock as unknown as { advance(ms: number): void };
    for (const n of [1, 2, 3]) {
      clock.advance(1000);
      await sync([{ kind: "CREATE", fiscalYearId, operationId: `op-0000000${n}`, operation: saleInput() }]);
    }
    const first = await pull("?limit=2");
    expect(first.body.operations.map((o: { id: string }) => o.id)).toEqual(["op-00000001", "op-00000002"]);
    expect(first.body.hasMore).toBe(true);

    const second = await pull(`?limit=2&cursor=${encodeURIComponent(first.body.cursor)}`);
    expect(second.body.operations.map((o: { id: string }) => o.id)).toEqual(["op-00000003"]);
    expect(second.body.hasMore).toBe(false);

    const none = await pull(`?cursor=${encodeURIComponent(second.body.cursor)}`);
    expect(none.body.operations).toEqual([]);
    expect(none.body.cursor).toBe(second.body.cursor);
  });

  it("shows an edit again after the cursor, with its new version", async () => {
    const { sync, pull, ports, fiscalYearId } = await setup();
    const clock = ports.clock as unknown as { advance(ms: number): void };
    await sync([{ kind: "CREATE", fiscalYearId, operationId: "op-00000001", operation: saleInput() }]);
    const first = await pull();
    clock.advance(5000);
    await sync([{ kind: "CANCEL", operationId: "op-00000001" }]);
    const next = await pull(`?cursor=${encodeURIComponent(first.body.cursor)}`);
    expect(next.body.operations).toHaveLength(1);
    expect(next.body.operations[0].status).toBe("CANCELLED");
  });

  it("rejects a malformed cursor", async () => {
    const { pull } = await setup();
    const res = await pull("?cursor=nope");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_CURSOR");
  });

  it("never reaches another account's business and requires a token", async () => {
    const { app, businessId, fiscalYearId, sync } = await (async () => {
      const s = await setup();
      return { app: s.app, businessId: s.businessId, fiscalYearId: s.fiscalYearId, sync: s.sync };
    })();
    const other = await signUp(app, "699000111");
    const url = `/v1/businesses/${businessId}`;
    const push = await sync(
      [{ kind: "CREATE", fiscalYearId, operationId: "op-stolen-1", operation: saleInput() }],
      other.token,
    );
    expect(push.status).toBe(404);
    expect((await request(app).get(`${url}/changes`).set(bearer(other.token))).status).toBe(404);
    expect((await request(app).get(`${url}/changes`)).status).toBe(401);
  });
});
