import { CampayPaymentProvider } from "../../../src/infrastructure/campay/campay-payment-provider";
import { ProviderRefusal, ProviderUnavailable } from "../../../src/application/use-cases/payments/payments";
import { loadConfig } from "../../../src/interface/config";
import { amountToCollect, applyOnlinePayment, Sale } from "../../../src/domain/operations/operation";
import { signCallback, WEBHOOK_KEY } from "../../support/payments";
import { makeOperation, saleInput } from "../../support/factories";

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

function fakeFetch(handler: (call: Call) => { status?: number; json?: unknown } | Error) {
  const calls: Call[] = [];
  const impl = (async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    const call: Call = {
      url,
      method: init.method,
      headers: init.headers,
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const answer = handler(call);
    if (answer instanceof Error) throw answer;
    return { status: answer.status ?? 200, json: async () => answer.json ?? {} };
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const tokenAnswer = { json: { token: "tok-1", expires_in: 3600 } };
const provider = (impl: typeof fetch, now = () => 1_000_000) =>
  new CampayPaymentProvider({
    baseUrl: "https://demo.campay.net/",
    username: "user",
    password: "pass",
    webhookKey: WEBHOOK_KEY,
    fetch: impl,
    now,
  });

describe("CampayPaymentProvider", () => {
  it("gets a token once, then asks for the payment with Campay's field names", async () => {
    const { impl, calls } = fakeFetch((call) =>
      call.url.endsWith("/api/token/")
        ? tokenAnswer
        : { json: { reference: "ref-1", ussd_code: "*126#", operator: "MTN" } },
    );
    const campay = provider(impl);
    const sent = await campay.collect({
      externalReference: "req-1",
      amount: 30000,
      payerPhone: "+237677777777",
      description: "Vente riz",
    });
    expect(sent).toEqual({ providerReference: "ref-1", operator: "MTN" });
    await campay.collect({ externalReference: "req-2", amount: 500, payerPhone: "+237699999999", description: "x" });

    expect(calls.filter((c) => c.url.endsWith("/api/token/"))).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "https://demo.campay.net/api/token/",
      body: { username: "user", password: "pass" },
    });
    expect(calls[1]).toMatchObject({
      method: "POST",
      url: "https://demo.campay.net/api/collect/",
      headers: { Authorization: "Token tok-1" },
      body: {
        amount: "30000",
        currency: "XAF",
        from: "237677777777",
        description: "Vente riz",
        external_reference: "req-1",
      },
    });
  });

  it("renews the token before it expires", async () => {
    let clock = 0;
    const { impl, calls } = fakeFetch((call) =>
      call.url.endsWith("/api/token/") ? tokenAnswer : { json: { reference: "r" } },
    );
    const campay = provider(impl, () => clock);
    const pay = () =>
      campay.collect({ externalReference: "a", amount: 1, payerPhone: "+237677777777", description: "d" });
    await pay();
    clock = 3_000_000; // 50 minutes
    await pay();
    clock = 3_550_000; // inside the last minute of the 3600 s token
    await pay();
    expect(calls.filter((c) => c.url.endsWith("/api/token/"))).toHaveLength(2);
  });

  it("renews a token Campay rejects, once", async () => {
    let tokens = 0;
    const { impl } = fakeFetch((call) => {
      if (call.url.endsWith("/api/token/")) return { json: { token: `tok-${(tokens += 1)}`, expires_in: 3600 } };
      return call.headers.Authorization === "Token tok-2" ? { json: { reference: "ok" } } : { status: 401 };
    });
    const sent = await provider(impl).collect({
      externalReference: "a",
      amount: 1,
      payerPhone: "+237677777777",
      description: "d",
    });
    expect(sent.providerReference).toBe("ok");
    expect(tokens).toBe(2);
  });

  it("turns Campay's ER codes into refusals, and everything else into 'unavailable'", async () => {
    const answer = (status: number, json: unknown) =>
      provider(fakeFetch((c) => (c.url.endsWith("/api/token/") ? tokenAnswer : { status, json })).impl).collect({
        externalReference: "a",
        amount: 1,
        payerPhone: "+237677777777",
        description: "d",
      });
    await expect(answer(400, { message: "Invalid phone", error_code: "ER101" })).rejects.toMatchObject({
      providerCode: "ER101",
    });
    await expect(answer(400, { detail: "ER102 unsupported" })).rejects.toBeInstanceOf(ProviderRefusal);
    await expect(answer(500, {})).rejects.toBeInstanceOf(ProviderUnavailable);
    await expect(answer(200, {})).rejects.toBeInstanceOf(ProviderUnavailable);
    await expect(answer(400, { message: "no code" })).rejects.toBeInstanceOf(ProviderUnavailable);
  });

  it("treats network failures and a refused token as 'unavailable'", async () => {
    await expect(
      provider(fakeFetch(() => new Error("ECONNRESET")).impl).collect({
        externalReference: "a",
        amount: 1,
        payerPhone: "+237677777777",
        description: "d",
      }),
    ).rejects.toBeInstanceOf(ProviderUnavailable);
    await expect(
      provider(fakeFetch(() => ({ status: 401, json: { detail: "bad credentials" } })).impl).transaction("r"),
    ).rejects.toBeInstanceOf(ProviderUnavailable);
  });

  it("reads a transaction back", async () => {
    const { impl, calls } = fakeFetch((c) =>
      c.url.endsWith("/api/token/")
        ? tokenAnswer
        : {
            json: {
              status: "SUCCESSFUL",
              amount: 30000,
              operator: "Orange",
              operator_reference: "OM1",
              reason: null,
              code: "c",
            },
          },
    );
    const tx = await provider(impl).transaction("ref/1");
    expect(tx).toEqual({
      status: "SUCCESSFUL",
      operator: "ORANGE",
      amount: 30000,
      operatorReference: "OM1",
      reason: null,
    });
    expect(calls[1].url).toBe("https://demo.campay.net/api/transaction/ref%2F1/");
    expect(calls[1].method).toBe("GET");
  });

  it("maps unknown statuses to pending and reads string amounts", async () => {
    const read = async (json: unknown) =>
      provider(fakeFetch((c) => (c.url.endsWith("/api/token/") ? tokenAnswer : { json })).impl).transaction("r");
    expect((await read({ status: "PENDING" })).status).toBe("PENDING");
    expect((await read({ status: "whatever" })).status).toBe("PENDING");
    expect(await read({ status: "FAILED", reason: "timeout" })).toMatchObject({
      status: "FAILED",
      reason: "timeout",
      amount: null,
    });
    expect((await read({ status: "SUCCESSFUL", amount: "30000.0" })).amount).toBe(30000);
  });

  it("copes with what the demo really sends: amount 0.00, empty operator reference, reason 'None'", async () => {
    const tx = await provider(
      fakeFetch((c) =>
        c.url.endsWith("/api/token/")
          ? tokenAnswer
          : {
              json: {
                status: "SUCCESSFUL",
                amount: "0.00",
                app_amount: "0.00",
                operator: "MTN",
                code: "D261221D0024BV",
                operator_reference: "",
                reason: "None",
              },
            },
      ).impl,
    ).transaction("r");
    expect(tx).toEqual({
      status: "SUCCESSFUL",
      operator: "MTN",
      amount: null,
      operatorReference: "D261221D0024BV",
      reason: null,
    });
  });

  describe("callback signature (JWT HS256)", () => {
    const campay = provider(fakeFetch(() => ({})).impl);
    it("accepts only a token signed with the webhook key", () => {
      expect(campay.isGenuineCallback(signCallback({ reference: "r" }))).toBe(true);
      expect(campay.isGenuineCallback(signCallback({ reference: "r" }, "another-key"))).toBe(false);
      const [h, p] = signCallback({ reference: "r" }).split(".");
      expect(campay.isGenuineCallback(`${h}.${p}.`)).toBe(false);
      expect(campay.isGenuineCallback(`${h}.${p}.AAAA`)).toBe(false);
      expect(campay.isGenuineCallback("not-a-jwt")).toBe(false);
      expect(campay.isGenuineCallback("")).toBe(false);
    });
    it("refuses another algorithm, even with a matching shape", () => {
      const header = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
      const payload = Buffer.from("{}").toString("base64url");
      expect(campay.isGenuineCallback(`${header}.${payload}.`)).toBe(false);
    });
    it("cannot verify anything without a webhook key", () => {
      const keyless = new CampayPaymentProvider({ baseUrl: "https://demo.campay.net", username: "u", password: "p" });
      expect(keyless.isGenuineCallback(signCallback({}))).toBe(false);
    });
  });
});

describe("online payment rules on a sale", () => {
  const sale = (overrides: Partial<Sale> = {}) => makeOperation(saleInput(), overrides) as Sale;

  it("computes what is left to collect", () => {
    expect(amountToCollect(sale({ amount: 30000, amountReceived: null }))).toBe(0);
    expect(amountToCollect(sale({ amount: 30000, amountReceived: 0 }))).toBe(30000);
    expect(amountToCollect(sale({ amount: 30000, amountReceived: 12000 }))).toBe(18000);
  });

  it("credits a payment, never above the total, and bumps the version", () => {
    const base = sale({ amount: 30000, amountReceived: 10000, version: 3 });
    const paid = applyOnlinePayment(base, { amount: 20000, method: "ORANGE_MONEY", reference: "R", now: 99 });
    expect(paid).toMatchObject({
      amountReceived: 30000,
      onlinePaid: 20000,
      paymentReference: "R",
      paymentMethod: "ORANGE_MONEY",
      version: 4,
      modifiedAt: 99,
    });
    const over = applyOnlinePayment(paid, { amount: 5000, method: "MTN_MOMO", reference: "R2", now: 100 });
    expect(over.amountReceived).toBe(30000);
    expect(over.onlinePaid).toBe(25000);
  });
});

describe("payments configuration", () => {
  const base = {
    DATABASE_URL: "postgres://x",
    SUPABASE_URL: "https://x.supabase.co",
    SUPABASE_ANON_KEY: "a",
    SUPABASE_SERVICE_ROLE_KEY: "b",
  };

  it("is off by default and defaults to the demo environment", () => {
    const config = loadConfig(base);
    expect(config.PAYMENTS_ENABLED).toBe(false);
    expect(config.CAMPAY_BASE_URL).toBe("https://demo.campay.net");
  });

  it("requires the credentials and a callback secret when switched on", () => {
    expect(() => loadConfig({ ...base, PAYMENTS_ENABLED: "true" })).toThrow(/CAMPAY_USERNAME/);
    expect(() =>
      loadConfig({
        ...base,
        PAYMENTS_ENABLED: "true",
        CAMPAY_USERNAME: "u",
        CAMPAY_PASSWORD: "p",
        CAMPAY_CALLBACK_SECRET: "short",
      }),
    ).toThrow();
    const ok = loadConfig({
      ...base,
      PAYMENTS_ENABLED: "true",
      CAMPAY_USERNAME: "u",
      CAMPAY_PASSWORD: "p",
      CAMPAY_CALLBACK_SECRET: "0123456789abcdef",
    });
    expect(ok.PAYMENTS_ENABLED).toBe(true);
  });

  it("rejects a value that is neither true nor false", () => {
    expect(() => loadConfig({ ...base, PAYMENTS_ENABLED: "yes" })).toThrow();
  });
});
