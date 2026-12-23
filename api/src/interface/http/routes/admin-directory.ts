import { Router } from "express";
import { AdminContainer } from "../../container";
import {
  adminAlertsQuerySchema,
  adminBusinessesQuerySchema,
  adminBusinessParamsSchema,
  adminFiscalYearsQuerySchema,
  adminOperationParamsSchema,
  adminOperationsQuerySchema,
  adminPaymentsQuerySchema,
  adminSearchQuerySchema,
  adminUserParamsSchema,
  adminUsersQuerySchema,
} from "../../schemas";
import { noteAuditTarget, requireRole } from "../admin-authenticate";

/**
 * Back-office consultation, DECISIONS D54. GET routes only: the portal reads the entrepreneurs' data and
 * never changes it (OPS-05). Mounted after the authentication middleware, so every call is audited.
 * All three roles may read; the lists of payments and administrators are narrower (see below).
 */
export function adminDirectoryRoutes(admin: AdminContainer): Router {
  const router = Router();
  for (const name of ["userId", "ownerId", "businessId", "operationId"]) {
    router.param(name, (_req, res, next, value: string) => {
      noteAuditTarget(res, value);
      next();
    });
  }
  const page = (query: { limit: number; offset: number }) => ({ limit: query.limit, offset: query.offset });

  router.get("/overview", async (_req, res) => {
    res.json(await admin.getOverview.execute());
  });

  router.get("/search", async (req, res) => {
    const { q } = adminSearchQuerySchema.parse(req.query);
    res.json(await admin.searchPlatform.execute({ text: q }));
  });

  router.get("/users", async (req, res) => {
    const query = adminUsersQuerySchema.parse(req.query);
    res.json(await admin.listUsers.execute({ ...query, page: page(query) }));
  });
  router.get("/users/:userId", async (req, res) => {
    res.json(await admin.getUser.execute(adminUserParamsSchema.parse(req.params)));
  });

  router.get("/businesses", async (req, res) => {
    const query = adminBusinessesQuerySchema.parse(req.query);
    res.json(await admin.listBusinesses.execute({ ...query, page: page(query) }));
  });
  // A business id is only unique per owner (primary key owner + id): both are in the URL.
  router.get("/businesses/:ownerId/:businessId", async (req, res) => {
    res.json(await admin.getBusiness.execute(adminBusinessParamsSchema.parse(req.params)));
  });

  router.get("/fiscal-years", async (req, res) => {
    const query = adminFiscalYearsQuerySchema.parse(req.query);
    res.json(await admin.listFiscalYears.execute({ ...query, page: page(query) }));
  });
  router.get("/dsf", async (req, res) => {
    const query = adminFiscalYearsQuerySchema.parse(req.query);
    res.json(await admin.listDsfTracking.execute({ ...query, page: page(query) }));
  });

  router.get("/operations", async (req, res) => {
    const { limit, offset, ...filter } = adminOperationsQuerySchema.parse(req.query);
    res.json(await admin.listOperations.execute({ filter, page: { limit, offset } }));
  });
  router.get("/operations/:ownerId/:businessId/:operationId", async (req, res) => {
    res.json(await admin.getOperationDetail.execute(adminOperationParamsSchema.parse(req.params)));
  });

  router.get("/alerts", async (req, res) => {
    const query = adminAlertsQuerySchema.parse(req.query);
    res.json(
      await admin.listAlerts.execute({
        severity: query.severity,
        includeResolved: query.includeResolved === "true",
        page: page(query),
      }),
    );
  });

  // Payer phone numbers (masked) are of use to support and administration, not to the accountant.
  router.get("/payments", requireRole("super_admin", "support"), async (req, res) => {
    const query = adminPaymentsQuerySchema.parse(req.query);
    res.json(await admin.listPayments.execute({ status: query.status, page: page(query) }));
  });

  router.get("/admins", requireRole("super_admin"), async (_req, res) => {
    res.json(await admin.listAdmins.execute());
  });

  return router;
}
