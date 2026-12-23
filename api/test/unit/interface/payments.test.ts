import request from "supertest";
import { saleInput, purchaseInput } from "../../support/factories";
import { createTestApp } from "../../support/app";
import { CALLBACK_SECRET, refusal, unavailable } from "../../support/payments";

type Harness = ReturnType<typeof createTestApp>;
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const PASSWORD = "motdepasse1";
const PAYER = "677777777";

async function setup(phone = "650123456") {
  const h = createTestApp();
  return { h, ...(await account(h, phone)) };
}

async function account(h: Harness, phone: string) {
  const reg = await request(h.app).post("/v1/auth/register").send({ phone, password: PASSWORD });
  const token = reg.body.session.accessToken as string;
  const biz = await request(h.app)
    .post("/v1/businesses")
    .set(bearer(token))
    .send({ name: `Boutique ${phone}`, activityType: "Commerce" });
  return { token, businessId: biz.body.business.id as string, fiscalYearId: biz.body.fiscalYear.id as string };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

async function addOperation(c: Ctx, operationId: string, operation: object) {
  const res = await request(c.h.app)
    .post(`/v1/businesses/${c.businessId}/fiscal-years/${c.fiscalYearId}/operations`)
    .set(bearer(c.token))
    .send({ operationId, operation });
  expect(res.status).toBe(201);
  return operationId;
}

/** A credit sale of 30 000 FCFA, nothing collected yet. */
const creditSale = (c: Ctx, id = "sale-0001", overrides = {}) =>
  addOperation(c, id, saleInput({ amountReceived: 0, ...overrides }));

const paymentUrl = (c: Ctx, operationId: string) =>
  `/v1/businesses/${c.businessId}/operations/${operationId}/payment-request`;

const ask = (c: Ctx, operationId: string, requestId = "req-00001", payerPhone = PAYER) =>
  request(c.h.app).post(paymentUrl(c, operationId)).set(bearer(c.token)).send({ requestId, payerPhone });

const poll = (c: Ctx, operationId: string) => request(c.h.app).get(paymentUrl(c, operationId)).set(bearer(c.token));

describe("payments: configuration", () => {
  it("tells the app whether payments are on, and that the money is fake", async () => {
    const { h, token } = await setup();
    const res = await request(h.app).get("/v1/payments/config").set(bearer(token));
    expect(res.body).toEqual({ enabled: true, provider: "CAMPAY", demo: true, currency: "XAF" });
  });

  it("answers 404 PAYMENTS_DISABLED when they are off", async () => {
    const h = createTestApp({ payments: undefined });
    const c = { h, ...(await account(h, "650123456")) };
    expect((await request(h.app).get("/v1/payments/config").set(bearer(c.token))).body).toEqual({ enabled: false });
    const id = await creditSale(c);
    const res = await ask(c, id);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("PAYMENTS_DISABLED");
    expect((await poll(c, id)).status).toBe(404);
  });

  it("requires a signed-in user", async () => {
    const { h } = await setup();
    expect((await request(h.app).get("/v1/payments/config")).status).toBe(401);
  });
});

describe("payments: collecting a sale", () => {
  it("sends the prompt, then credits the sale once the customer has paid", async () => {
    const c = await setup();
    const id = await creditSale(c);
    const created = await ask(c, id);
    expect(created.status).toBe(201);
    expect(created.body.paymentRequest).toMatchObject({
      status: "PENDING",
      amount: 30000,
      currency: "XAF",
      payerPhone: "+237677777777",
      providerReference: "campay-ref-1",
    });
    expect(c.h.paymentParts.provider.collected).toEqual([
      expect.objectContaining({ externalReference: "req-00001", amount: 30000, payerPhone: "+237677777777" }),
    ]);

    const waiting = await poll(c, id);
    expect(waiting.body.paymentRequest.status).toBe("PENDING");
    expect(waiting.body.operation.amountReceived).toBe(0);

    c.h.paymentParts.provider.settle("campay-ref-1", {
      status: "SUCCESSFUL",
      amount: 30000,
      operatorReference: "MP1234",
    });
    const done = await poll(c, id);
    expect(done.body.paymentRequest.status).toBe("SUCCESSFUL");
    expect(done.body.operation).toMatchObject({
      amountReceived: 30000,
      onlinePaid: 30000,
      paymentMethod: "MTN_MOMO",
      paymentReference: "MP1234",
      version: 2,
    });

    // Asking again changes nothing: the money is credited exactly once.
    const again = await poll(c, id);
    expect(again.body.operation).toMatchObject({ amountReceived: 30000, onlinePaid: 30000, version: 2 });
  });

  it("makes the credited sale reach the phone through /changes and sends the year back to preparation", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "SUCCESSFUL", amount: 30000 });
    await poll(c, id);
    const changes = await request(c.h.app).get(`/v1/businesses/${c.businessId}/changes`).set(bearer(c.token));
    const sale = changes.body.operations.find((o: { id: string }) => o.id === id);
    expect(sale.onlinePaid).toBe(30000);
    const years = await request(c.h.app).get(`/v1/businesses/${c.businessId}/fiscal-years`).set(bearer(c.token));
    expect(years.body.fiscalYears[0].status).toBe("IN_PREPARATION");
  });

  it("uses Orange Money when Orange reports the payment", async () => {
    const c = await setup();
    c.h.paymentParts.provider.operator = "ORANGE";
    const id = await creditSale(c);
    await ask(c, id, "req-00001", "699999999");
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "SUCCESSFUL", amount: 30000 });
    expect((await poll(c, id)).body.operation.paymentMethod).toBe("ORANGE_MONEY");
  });

  it("asks only for what is still due on a partly paid sale", async () => {
    const c = await setup();
    const id = await creditSale(c, "sale-0002", { amountReceived: 10000 });
    const res = await ask(c, id);
    expect(res.body.paymentRequest.amount).toBe(20000);
  });

  it("keeps the sale untouched when the customer refuses, and allows a new attempt", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "FAILED", reason: "USER_REFUSED" });
    const failed = await poll(c, id);
    expect(failed.body.paymentRequest).toMatchObject({ status: "FAILED", reason: "USER_REFUSED" });
    expect(failed.body.operation).toMatchObject({ amountReceived: 0, version: 1 });

    const retry = await ask(c, id, "req-00002");
    expect(retry.status).toBe(201);
    expect(retry.body.paymentRequest.providerReference).toBe("campay-ref-2");
  });

  it("refuses to credit a different amount than the one requested", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "SUCCESSFUL", amount: 100 });
    const res = await poll(c, id);
    expect(res.body.paymentRequest).toMatchObject({ status: "FAILED", reason: "AMOUNT_MISMATCH:100" });
    expect(res.body.operation.amountReceived).toBe(0);
  });

  it("stays pending when the provider cannot be reached while polling", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    c.h.paymentParts.provider.transactionError = unavailable();
    const res = await poll(c, id);
    expect(res.status).toBe(200);
    expect(res.body.paymentRequest.status).toBe("PENDING");
  });

  it("answers null before any request", async () => {
    const c = await setup();
    const id = await creditSale(c);
    const res = await poll(c, id);
    expect(res.body.paymentRequest).toBeNull();
    expect(res.body.operation.id).toBe(id);
  });
});

describe("payments: safety rules", () => {
  it("never sends a second prompt when the same request id is replayed", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    const replay = await ask(c, id);
    expect(replay.status).toBe(201);
    expect(replay.body.paymentRequest.providerReference).toBe("campay-ref-1");
    expect(c.h.paymentParts.provider.collected).toHaveLength(1);
  });

  it("allows one pending request per sale", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    const second = await ask(c, id, "req-00002");
    expect(second.status).toBe(409);
    expect(second.body.error).toMatchObject({ code: "PAYMENT_ALREADY_PENDING", requestId: "req-00001" });
    expect(c.h.paymentParts.provider.collected).toHaveLength(1);
  });

  it("brings a stale pending request up to date before refusing a new one", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "FAILED" });
    expect((await ask(c, id, "req-00002")).status).toBe(201);
  });

  it("refuses what cannot be collected", async () => {
    const c = await setup();
    const paid = await addOperation(c, "sale-paid-1", saleInput());
    expect((await ask(c, paid)).body.error.code).toBe("NOTHING_TO_COLLECT");

    const purchase = await addOperation(c, "purchase-01", purchaseInput());
    expect((await ask(c, purchase)).body.error.code).toBe("OPERATION_NOT_PAYABLE");

    const cancelled = await creditSale(c, "sale-gone-1");
    await request(c.h.app)
      .post(`/v1/businesses/${c.businessId}/operations/${cancelled}/cancel`)
      .set(bearer(c.token))
      .send({ reason: "erreur" });
    expect((await ask(c, cancelled)).body.error.code).toBe("OPERATION_NOT_PAYABLE");

    const open = await creditSale(c, "sale-open-1");
    const owner = [...(c.h.ports.users as unknown as { store: Map<string, unknown> }).store.keys()][0];
    const year = await c.h.ports.fiscalYears.find(owner, c.businessId, c.fiscalYearId);
    await c.h.ports.fiscalYears.save(owner, { ...year!, status: "CLOSED" });
    expect((await ask(c, open)).body.error.code).toBe("FISCAL_YEAR_CLOSED");
    expect(c.h.paymentParts.provider.collected).toHaveLength(0);
  });

  it("validates the phone number and the request id", async () => {
    const c = await setup();
    const id = await creditSale(c);
    expect((await ask(c, id, "req-00001", "12345")).body.error.code).toBe("INVALID_PHONE");
    expect((await ask(c, id, "x", PAYER)).body.error.code).toBe("INVALID_ID");
  });

  it("does not let another account see or collect a sale", async () => {
    const c = await setup();
    const id = await creditSale(c);
    const other = { ...c, ...(await account(c.h, "650999888")) };
    expect((await ask({ ...other, businessId: c.businessId }, id)).status).toBe(404);
    expect((await poll(other, id)).status).toBe(404);
    expect(c.h.paymentParts.provider.collected).toHaveLength(0);
  });

  it("translates the provider's refusals and marks the request failed", async () => {
    const c = await setup();
    const id = await creditSale(c);
    c.h.paymentParts.provider.failNextCollect = refusal("ER101");
    const bad = await ask(c, id);
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("INVALID_PAYER_PHONE");

    c.h.paymentParts.provider.failNextCollect = refusal("ER102");
    expect((await ask(c, id, "req-00002")).body.error.code).toBe("UNSUPPORTED_OPERATOR");

    c.h.paymentParts.provider.failNextCollect = unavailable();
    const down = await ask(c, id, "req-00003");
    expect(down.status).toBe(502);
    expect(down.body.error.code).toBe("PAYMENT_PROVIDER_UNAVAILABLE");
    // None of these left a pending request behind: a new try is possible.
    expect((await ask(c, id, "req-00004")).status).toBe(201);
  });

  it("an edit cannot erase money already collected online", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "SUCCESSFUL", amount: 30000, operatorReference: "MP9" });
    await poll(c, id);

    const url = `/v1/businesses/${c.businessId}/operations/${id}`;
    const stale = await request(c.h.app)
      .put(url)
      .set(bearer(c.token))
      .send({ operation: saleInput({ amountReceived: 0 }) });
    expect(stale.status).toBe(422);
    expect(stale.body.error.code).toBe("AMOUNT_BELOW_ONLINE_PAYMENTS");

    const ok = await request(c.h.app)
      .put(url)
      .set(bearer(c.token))
      .send({ operation: saleInput({ product: "Riz 50 kg" }) });
    expect(ok.status).toBe(200);
    expect(ok.body.operation).toMatchObject({ onlinePaid: 30000, paymentReference: "MP9", product: "Riz 50 kg" });
  });

  it("records a payment that arrives after the sale was cancelled without crediting anything", async () => {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    await request(c.h.app).post(`/v1/businesses/${c.businessId}/operations/${id}/cancel`).set(bearer(c.token)).send({});
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "SUCCESSFUL", amount: 30000 });
    const res = await poll(c, id);
    expect(res.body.paymentRequest).toMatchObject({ status: "SUCCESSFUL", reason: "SALE_NOT_ACTIVE" });
    expect(res.body.operation.amountReceived).toBe(0);
  });
});

describe("payments: provider callback", () => {
  const callback = (c: Ctx, query: string, body?: object) =>
    body
      ? request(c.h.app).post(`/v1/payments/campay/callback${query}`).send(body)
      : request(c.h.app).get(`/v1/payments/campay/callback${query}`);
  const good = `?k=${CALLBACK_SECRET}`;

  async function pendingSale() {
    const c = await setup();
    const id = await creditSale(c);
    await ask(c, id);
    return { c, id };
  }

  it("answers 404 without the right secret, and changes nothing", async () => {
    const { c, id } = await pendingSale();
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "SUCCESSFUL", amount: 30000 });
    expect((await callback(c, "?k=wrong", { reference: "campay-ref-1" })).status).toBe(404);
    expect((await callback(c, "", { reference: "campay-ref-1" })).status).toBe(404);
    expect(c.h.paymentParts.requests.store.get(`${await sessionOwner(c, id)}/req-00001`)?.status).toBe("PENDING");
  });

  it("credits the sale after reading the transaction back, once, however many callbacks arrive", async () => {
    const { c, id } = await pendingSale();
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "SUCCESSFUL", amount: 30000, operatorReference: "MP7" });
    expect((await callback(c, good, { reference: "campay-ref-1" })).status).toBe(200);
    expect((await callback(c, good, { reference: "campay-ref-1" })).status).toBe(200);
    expect((await callback(c, `${good}&reference=campay-ref-1`)).status).toBe(200); // GET works too
    const res = await poll(c, id);
    expect(res.body.paymentRequest.status).toBe("SUCCESSFUL");
    expect(res.body.operation).toMatchObject({ onlinePaid: 30000, paymentReference: "MP7", version: 2 });
  });

  it("does not believe the callback's content: a 'success' with a pending transaction credits nothing", async () => {
    const { c, id } = await pendingSale();
    await callback(c, good, { reference: "campay-ref-1", status: "SUCCESSFUL", amount: 30000 });
    const res = await poll(c, id);
    expect(res.body.paymentRequest.status).toBe("PENDING");
    expect(res.body.operation.amountReceived).toBe(0);
  });

  it("ignores a callback whose signature is not genuine", async () => {
    const { c, id } = await pendingSale();
    c.h.paymentParts.provider.settle("campay-ref-1", { status: "SUCCESSFUL", amount: 30000 });
    await callback(c, good, { reference: "campay-ref-1", signature: "forged.jwt.value" });
    expect((await c.h.paymentParts.requests.findByProviderReference("campay-ref-1"))?.status).toBe("PENDING");
    await callback(c, good, { reference: "campay-ref-1", signature: "valid.jwt.value" });
    expect((await poll(c, id)).body.paymentRequest.status).toBe("SUCCESSFUL");
  });

  it("answers 200 for an unknown reference and for a missing one", async () => {
    const { c } = await pendingSale();
    expect((await callback(c, good, { reference: "nope" })).status).toBe(200);
    expect((await callback(c, good, {})).status).toBe(200);
  });

  it("is 404 when payments are off", async () => {
    const h = createTestApp({ payments: undefined });
    const res = await request(h.app).post(`/v1/payments/campay/callback?k=${CALLBACK_SECRET}`).send({});
    expect(res.status).toBe(404);
  });
});

async function sessionOwner(c: Ctx, _operationId: string): Promise<string> {
  const stored = [...c.h.paymentParts.requests.store.values()][0];
  return stored.ownerId;
}
