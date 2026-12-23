import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { summarize } from "../../../domain/admin/admin";
import { AdminContainer } from "../../container";
import { adminLoginSchema, adminPasswordSchema, adminTotpSchema, auditQuerySchema, noInputSchema } from "../../schemas";
import { authenticateAdmin, bearerToken, currentAdmin, currentTokenHash, requireRole } from "../admin-authenticate";
import { ErrorLogger } from "../errors";
import { adminDirectoryRoutes } from "./admin-directory";
import { input } from "./helpers";

/** Back-office API, under `/v1/admin`. Own sessions (password + TOTP), see DECISIONS D46 / D51. */
export function adminRoutes(admin: AdminContainer, log: ErrorLogger, limitPublicRoutes: boolean): Router {
  const router = Router();
  if (limitPublicRoutes) {
    router.use(
      "/auth",
      rateLimit({
        windowMs: 10 * 60 * 1000,
        limit: 40,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { error: { code: "TOO_MANY_REQUESTS", message: "Trop de requêtes, réessayez dans quelques minutes" } },
      }),
    );
  }

  // Steps 1 and 2 of the sign-in: only a pending token (password checked) is needed.
  router.post("/auth/login", async (req, res) => {
    const { email, password } = input(adminLoginSchema, req);
    res.json(await admin.login.execute({ email, password, ip: req.ip }));
  });
  router.post("/auth/totp/enrol", async (req, res) => {
    input(noInputSchema, req);
    res.json(await admin.enrolTotp.execute({ pendingToken: bearerToken(req.header("authorization")) }));
  });
  router.post("/auth/totp/verify", async (req, res) => {
    const { code } = input(adminTotpSchema, req);
    res.json(
      await admin.verifyTotp.execute({ pendingToken: bearerToken(req.header("authorization")), code, ip: req.ip }),
    );
  });

  // Everything below needs a fully authenticated session and is audited.
  router.use(authenticateAdmin(admin, log));

  router.post("/auth/logout", async (req, res) => {
    input(noInputSchema, req);
    await admin.logout.execute({ admin: currentAdmin(res), tokenHash: currentTokenHash(res), ip: req.ip });
    res.json({ ok: true });
  });
  router.get("/me", (_req, res) => {
    res.json({ admin: summarize(currentAdmin(res)) });
  });
  router.post("/me/password", async (req, res) => {
    const body = input(adminPasswordSchema, req);
    await admin.changePassword.execute({
      admin: currentAdmin(res),
      tokenHash: currentTokenHash(res),
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    res.json({ ok: true });
  });
  router.get("/health", (_req, res) => {
    res.json({ status: "ok", role: currentAdmin(res).role });
  });
  router.get("/audit-log", requireRole("super_admin"), async (req, res) => {
    const query = auditQuerySchema.parse(req.query);
    res.json(await admin.listAuditLog.execute(query));
  });
  router.use(adminDirectoryRoutes(admin));
  return router;
}
