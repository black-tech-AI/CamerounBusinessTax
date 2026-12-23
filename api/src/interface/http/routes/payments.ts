import { timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { notFoundError } from "../../../domain/shared/errors";
import { Container } from "../../container";
import { paymentRequestSchema, paymentStatusSchema } from "../../schemas";
import { callerId } from "../authenticate";
import { input } from "./helpers";

type Payments = NonNullable<Container["payments"]>;

const disabled = () => notFoundError("PAYMENTS_DISABLED", "Les paiements ne sont pas activés");
const view = (settings: Payments["settings"]) => ({ ...settings, demo: settings.demo });

/** Routes of the entrepreneur, behind `authenticate`. */
export function paymentRoutes(container: Container): Router {
  const router = Router();
  const owner = (res: Parameters<typeof callerId>[0]) => ({ ownerId: callerId(res) });
  const payments = (): Payments => {
    if (container.payments === null) throw disabled();
    return container.payments;
  };

  router.get("/payments/config", (_req, res) => {
    const enabled = container.payments !== null;
    res.json({ enabled, ...(container.payments ? view(container.payments.settings) : {}) });
  });

  router.post("/businesses/:businessId/operations/:operationId/payment-request", async (req, res) => {
    const request = payments().request;
    res.status(201).json(await request.execute({ ...owner(res), ...input(paymentRequestSchema, req) }));
  });

  router.get("/businesses/:businessId/operations/:operationId/payment-request", async (req, res) => {
    res.json(await payments().status.execute({ ...owner(res), ...input(paymentStatusSchema, req) }));
  });
  return router;
}

const sameSecret = (given: unknown, expected: string): boolean => {
  if (typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Public route called by Campay (not by the app): `…/callback?k=<secret>`. The secret keeps strangers out;
 * the callback content is never trusted (the transaction is read back from Campay). Always answers 200.
 */
export function paymentCallbackRoutes(container: Container, limitPublicRoutes: boolean): Router {
  const router = Router();
  router.use(express.urlencoded({ extended: false, limit: "100kb" }));
  if (limitPublicRoutes) {
    router.use(rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false }));
  }
  router.all("/callback", async (req, res) => {
    const payments = container.payments;
    if (payments === null || !sameSecret(req.query.k, payments.callbackSecret)) {
      res.status(404).end();
      return;
    }
    const data = {
      ...(req.query as object),
      ...(req.body && typeof req.body === "object" ? (req.body as object) : {}),
    } as {
      reference?: unknown;
      signature?: unknown;
    };
    await payments.callback.execute({ reference: data.reference, signature: data.signature });
    res.status(200).end();
  });
  return router;
}
