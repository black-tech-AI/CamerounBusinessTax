import { Router } from "express";
import { PageRequest } from "../../../application/ports/admin-directory";
import { AdminContainer } from "../../container";
import {
  adminAccountActionSchema,
  adminCreateSchema,
  adminIdParamsSchema,
  adminResetPasswordSchema,
  adminUpdateSchema,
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
import { CsvColumn, collectRows, isoTime, sendCsv, toCsv } from "../csv";
import { currentAdmin, noteAuditDetails, noteAuditTarget, requireRole } from "../admin-authenticate";

/**
 * Back-office consultation (DECISIONS D54) and actions on accounts (D55). Business data is read only (OPS-05):
 * the only writes are the four account actions below, each with a mandatory reason. Mounted after the authentication middleware, so every call is audited.
 * All three roles may read; the lists of payments and administrators are narrower (see below).
 */
export function adminDirectoryRoutes(admin: AdminContainer): Router {
  const router = Router();
  for (const name of ["userId", "adminId", "ownerId", "businessId", "operationId"]) {
    router.param(name, (_req, res, next, value: string) => {
      noteAuditTarget(res, value);
      next();
    });
  }
  const page = (query: { limit: number; offset: number }) => ({ limit: query.limit, offset: query.offset });

  // CSV exports (USR-07, ENT, EXP-02, OPS-04): same filters as the lists, read-only, ten thousand rows at most.
  // The request itself (path and filters) is in the audit log; the row count is added to it.
  const exportFile = async <T>(
    res: Parameters<typeof noteAuditDetails>[0],
    name: string,
    fetchPage: (page: { limit: number; offset: number }) => Promise<{ items: T[]; total: number }>,
    columns: readonly CsvColumn<T>[],
  ) => {
    const { rows, total, truncated } = await collectRows(fetchPage);
    noteAuditDetails(res, { rows: rows.length, total, truncated });
    const day = new Date().toISOString().slice(0, 10);
    sendCsv(res, `${name}-${day}.csv`, toCsv(columns, rows), truncated);
  };
  router.get("/users.csv", async (req, res) => {
    const { limit, offset, ...query } = adminUsersQuerySchema.parse(req.query);
    void [limit, offset];
    await exportFile(res, "comptes", (page: PageRequest) => admin.listUsers.execute({ ...query, page }), [
      { header: "Identifiant", value: (u) => u.id },
      { header: "Telephone", value: (u) => u.phone },
      { header: "Inscription", value: (u) => isoTime(u.createdAt) },
      { header: "Entreprises", value: (u) => u.businessCount },
      { header: "Statut", value: (u) => u.status },
    ]);
  });
  router.get("/businesses.csv", async (req, res) => {
    const { limit, offset, ...query } = adminBusinessesQuerySchema.parse(req.query);
    void [limit, offset];
    await exportFile(res, "entreprises", (page: PageRequest) => admin.listBusinesses.execute({ ...query, page }), [
      { header: "Proprietaire", value: (b) => b.ownerId },
      { header: "Identifiant", value: (b) => b.id },
      { header: "Nom", value: (b) => b.name, freeText: true },
      { header: "Activite", value: (b) => b.activityType, freeText: true },
      { header: "NIU", value: (b) => b.taxpayerNumber, freeText: true },
      { header: "Regime", value: (b) => b.regime },
      { header: "Telephone proprietaire", value: (b) => b.ownerPhone },
      { header: "Creation", value: (b) => isoTime(b.createdAt) },
      { header: "Exercices", value: (b) => b.fiscalYearCount },
      { header: "Operations", value: (b) => b.operationCount },
    ]);
  });
  router.get("/fiscal-years.csv", async (req, res) => {
    const { limit, offset, ...query } = adminFiscalYearsQuerySchema.parse(req.query);
    void [limit, offset];
    await exportFile(res, "exercices", (page: PageRequest) => admin.listFiscalYears.execute({ ...query, page }), [
      { header: "Entreprise", value: (f) => f.businessName, freeText: true },
      { header: "NIU", value: (f) => f.taxpayerNumber, freeText: true },
      { header: "Debut", value: (f) => f.startDate },
      { header: "Fin", value: (f) => f.endDate },
      { header: "Statut", value: (f) => f.status },
      { header: "Operations", value: (f) => f.operationCount },
      { header: "Alertes bloquantes ouvertes", value: (f) => f.openBlockingAlerts },
      { header: "DSF generee le", value: (f) => isoTime(f.dsfGeneratedAt) },
      { header: "Cloture le", value: (f) => isoTime(f.closedAt) },
    ]);
  });
  router.get("/operations.csv", async (req, res) => {
    const { limit, offset, ...filter } = adminOperationsQuerySchema.parse(req.query);
    void [limit, offset];
    await exportFile(res, "operations", (page: PageRequest) => admin.listOperations.execute({ filter, page }), [
      { header: "Date", value: (o) => o.date },
      { header: "Entreprise", value: (o) => o.businessName, freeText: true },
      { header: "Type", value: (o) => o.type },
      { header: "Montant FCFA", value: (o) => o.amount },
      { header: "Categorie", value: (o) => o.categoryLabel, freeText: true },
      { header: "Paiement", value: (o) => o.paymentMethod },
      { header: "Statut", value: (o) => o.status },
      { header: "Justificatifs", value: (o) => o.receiptCount },
      { header: "Version", value: (o) => o.version },
      { header: "Modifiee le", value: (o) => isoTime(o.modifiedAt) },
    ]);
  });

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

  router.get("/users/:userId/login-history", async (req, res) => {
    res.json(await admin.loginHistory.execute(adminUserParamsSchema.parse(req.params)));
  });

  // Actions on an account (USR-03): super admin and support, a reason is required and goes to the audit log.
  const act = requireRole("super_admin", "support");
  const withReason = (res: Parameters<typeof noteAuditDetails>[0], reason: string) => noteAuditDetails(res, { reason });
  router.post("/users/:userId/lock", act, async (req, res) => {
    const { userId } = adminUserParamsSchema.parse(req.params);
    const { reason } = adminAccountActionSchema.parse(req.body ?? {});
    withReason(res, reason);
    res.json(await admin.lockUser.execute({ userId }));
  });
  router.post("/users/:userId/unlock", act, async (req, res) => {
    const { userId } = adminUserParamsSchema.parse(req.params);
    const { reason } = adminAccountActionSchema.parse(req.body ?? {});
    withReason(res, reason);
    res.json(await admin.unlockUser.execute({ userId }));
  });
  router.post("/users/:userId/suspend", act, async (req, res) => {
    const { userId } = adminUserParamsSchema.parse(req.params);
    const { reason } = adminAccountActionSchema.parse(req.body ?? {});
    withReason(res, reason);
    res.json(await admin.suspendUser.execute({ userId, adminId: currentAdmin(res).id, reason }));
  });
  router.post("/users/:userId/reactivate", act, async (req, res) => {
    const { userId } = adminUserParamsSchema.parse(req.params);
    const { reason } = adminAccountActionSchema.parse(req.body ?? {});
    withReason(res, reason);
    res.json(await admin.reactivateUser.execute({ userId }));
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

  // Administrator accounts (ADM-02 to ADM-04): super admin only. Passwords are never written to the audit log.
  const manage = requireRole("super_admin");
  router.post("/admins", manage, async (req, res) => {
    const body = adminCreateSchema.parse(req.body ?? {});
    const created = await admin.createAdmin.execute({ actor: currentAdmin(res), ...body });
    noteAuditTarget(res, created.admin.id);
    noteAuditDetails(res, { email: created.admin.email, role: created.admin.role });
    res.status(201).json(created);
  });
  router.patch("/admins/:adminId", manage, async (req, res) => {
    const { adminId } = adminIdParamsSchema.parse(req.params);
    const body = adminUpdateSchema.parse(req.body ?? {});
    const result = await admin.updateAdmin.execute({ actor: currentAdmin(res), adminId, ...body });
    noteAuditDetails(res, { from: result.previousRole, to: result.admin.role });
    res.json({ admin: result.admin });
  });
  for (const [action, status] of [
    ["disable", "DISABLED"],
    ["enable", "ACTIVE"],
  ] as const) {
    router.post(`/admins/:adminId/${action}`, manage, async (req, res) => {
      const { adminId } = adminIdParamsSchema.parse(req.params);
      const { reason } = adminAccountActionSchema.parse(req.body ?? {});
      withReason(res, reason);
      res.json(await admin.setAdminStatus.execute({ actor: currentAdmin(res), adminId, status }));
    });
  }
  router.post("/admins/:adminId/reset-totp", manage, async (req, res) => {
    const { adminId } = adminIdParamsSchema.parse(req.params);
    const { reason } = adminAccountActionSchema.parse(req.body ?? {});
    withReason(res, reason);
    res.json(await admin.resetAdminTotp.execute({ actor: currentAdmin(res), adminId }));
  });
  router.post("/admins/:adminId/reset-password", manage, async (req, res) => {
    const { adminId } = adminIdParamsSchema.parse(req.params);
    const { password } = adminResetPasswordSchema.parse(req.body ?? {});
    res.json(await admin.resetAdminPassword.execute({ actor: currentAdmin(res), adminId, password }));
  });

  return router;
}
