import { createHmac, timingSafeEqual } from "node:crypto";
import { ProviderRefusal, ProviderUnavailable } from "../../application/use-cases/payments/payments";
import { PaymentProvider, ProviderTransaction } from "../../application/ports/payments";
import { PaymentOperator } from "../../domain/payments/payment-request";

export interface CampayOptions {
  /** `https://demo.campay.net` (fake money). */
  baseUrl: string;
  username: string;
  password: string;
  /** Key of the application's webhook, used to check the callback signature. Optional. */
  webhookKey?: string;
  /** Replaceable in tests; production uses the global `fetch`. */
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

const toOperator = (value: unknown): PaymentOperator | null => {
  const text = typeof value === "string" ? value.toUpperCase() : "";
  if (text.includes("MTN")) return "MTN";
  if (text.includes("ORANGE")) return "ORANGE";
  return null;
};

/** Campay sends the text "None" (a Python null) when there is no reason. */
const reasonText = (value: unknown): string | null => {
  const text = asText(value);
  return text === null || /^none$/i.test(text) ? null : text;
};

const asText = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

/**
 * Campay (https://campay.net): collects mobile-money payments from MTN and Orange customers.
 * Endpoints used: POST /api/token/, POST /api/collect/, GET /api/transaction/{reference}/.
 * Everything here follows Campay's public API documentation; exact error bodies are not documented,
 * so a refusal is recognised by its `ER…` code wherever it appears in the answer.
 */
export class CampayPaymentProvider implements PaymentProvider {
  private token: { value: string; expiresAt: number } | null = null;
  private readonly http: typeof fetch;
  private readonly now: () => number;
  private readonly baseUrl: string;

  constructor(private readonly options: CampayOptions) {
    this.http = options.fetch ?? fetch;
    this.now = options.now ?? Date.now;
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
  }

  async collect(params: { externalReference: string; amount: number; payerPhone: string; description: string }) {
    const body = {
      amount: String(params.amount),
      currency: "XAF",
      from: params.payerPhone.replace(/^\+/, ""),
      description: params.description,
      external_reference: params.externalReference,
    };
    const { status, json } = await this.call("POST", "/api/collect/", body);
    const reference = asText(json.reference);
    if (status >= 400 || reference === null) throw this.refusalOrUnavailable(status, json);
    return { providerReference: reference, operator: toOperator(json.operator) };
  }

  async transaction(providerReference: string): Promise<ProviderTransaction> {
    const { status, json } = await this.call("GET", `/api/transaction/${encodeURIComponent(providerReference)}/`);
    if (status >= 400) throw new ProviderUnavailable(`Campay answered ${status} for a transaction`);
    const raw = typeof json.status === "string" ? json.status.toUpperCase() : "";
    const amount = Number(json.amount);
    return {
      status: raw === "SUCCESSFUL" ? "SUCCESSFUL" : raw === "FAILED" ? "FAILED" : "PENDING",
      operator: toOperator(json.operator),
      // The demo environment reports "0.00" (observed 21/12/2026): a zero amount means "not reported", not "nothing paid".
      amount: Number.isFinite(amount) && amount > 0 ? amount : null,
      operatorReference: asText(json.operator_reference) ?? asText(json.code),
      reason: reasonText(json.reason),
    };
  }

  /** The callback `signature` is a JWT (HS256) signed with the application's webhook key. */
  isGenuineCallback(signature: string): boolean {
    const key = this.options.webhookKey;
    const parts = signature.split(".");
    if (!key || parts.length !== 3) return false;
    try {
      const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as { alg?: string };
      if (header.alg !== "HS256") return false;
      const expected = createHmac("sha256", key).update(`${parts[0]}.${parts[1]}`).digest();
      const given = Buffer.from(parts[2], "base64url");
      return expected.length === given.length && timingSafeEqual(expected, given);
    } catch {
      return false;
    }
  }

  private refusalOrUnavailable(status: number, json: Record<string, unknown>): Error {
    const code = /ER\d{3}/.exec(JSON.stringify(json))?.[0];
    if (code && status >= 400 && status < 500) return new ProviderRefusal(code, `Campay refused the request (${code})`);
    return new ProviderUnavailable(`Campay answered ${status}`);
  }

  /** One authenticated call; a rejected token is renewed once. Network trouble becomes ProviderUnavailable. */
  private async call(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    retried = false,
  ): Promise<{ status: number; json: Record<string, unknown> }> {
    const token = await this.accessToken();
    const response = await this.send(method, path, body, token);
    if (response.status === 401 && !retried) {
      this.token = null;
      return this.call(method, path, body, true);
    }
    return response;
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.now() < this.token.expiresAt - 60_000) return this.token.value;
    const { status, json } = await this.send("POST", "/api/token/", {
      username: this.options.username,
      password: this.options.password,
    });
    const value = asText(json.token);
    if (status >= 400 || value === null) throw new ProviderUnavailable(`Campay token request failed (${status})`);
    const seconds = Number(json.expires_in);
    this.token = { value, expiresAt: this.now() + (Number.isFinite(seconds) ? seconds : 300) * 1000 };
    return value;
  }

  private async send(
    method: string,
    path: string,
    body?: unknown,
    token?: string,
  ): Promise<{ status: number; json: Record<string, unknown> }> {
    try {
      const response = await this.http(`${this.baseUrl}${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Token ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 15_000),
      });
      const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      return { status: response.status, json: json && typeof json === "object" ? json : {} };
    } catch (error) {
      throw new ProviderUnavailable("Campay could not be reached", { cause: error });
    }
  }
}
