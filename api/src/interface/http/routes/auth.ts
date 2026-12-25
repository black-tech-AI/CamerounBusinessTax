import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { Container } from "../../container";
import { loginSchema, noInputSchema, refreshSchema, registerSchema, resetPasswordSchema } from "../../schemas";
import { authenticate, callerId } from "../authenticate";
import { input } from "./helpers";
import { TokenVerifier } from "../../../application/ports/auth";

/** Public routes are limited per IP on top of the per-account lock (5 failures / 15 min). */
export function authRoutes(container: Container, tokens: TokenVerifier, limitPublicRoutes: boolean): Router {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 40,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "TOO_MANY_REQUESTS", message: "Trop de requêtes, réessayez dans quelques minutes" } },
  });
  if (limitPublicRoutes) router.use(limiter);

  router.post("/register", async (req, res) => {
    res.status(201).json(await container.register.execute(input(registerSchema, req)));
  });
  router.post("/login", async (req, res) => {
    const context = {
      ip: req.ip,
      userAgent: req.get("user-agent"),
      appVersion: req.get("x-app-version"),
    };
    res.json(await container.login.execute({ ...input(loginSchema, req), context }));
  });
  router.post("/refresh", async (req, res) => {
    res.json({ session: await container.refreshSession.execute(input(refreshSchema, req)) });
  });
  router.post("/reset-password", async (req, res) => {
    res.json(await container.resetPassword.execute(input(resetPasswordSchema, req)));
  });
  router.post("/logout", authenticate(tokens), async (req, res) => {
    input(noInputSchema, req);
    await container.logout.execute({ userId: callerId(res) });
    res.json({ ok: true });
  });
  return router;
}
