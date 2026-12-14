import { Router } from "express";
import { Container } from "../../container";
import {
  addReceiptSchema,
  alertsQuerySchema,
  exportDsfSchema,
  businessIdSchema,
  cancelOperationSchema,
  categoryRefSchema,
  createCategorySchema,
  createOperationSchema,
  fiscalYearRefSchema,
  listOperationsSchema,
  operationRefSchema,
  pullChangesSchema,
  syncOperationsSchema,
  receiptUploadSchema,
  removeReceiptSchema,
  renameCategorySchema,
  updateOperationSchema,
} from "../../schemas";
import { callerId } from "../authenticate";
import { input } from "./helpers";

// Operation ids are chosen by the app; for the update/cancel/get routes it comes from the URL.
const createBody = createOperationSchema;
const operationBody = updateOperationSchema;

/** All routes here are already behind `authenticate`. */
export function operationRoutes(container: Container): Router {
  const router = Router();
  const owner = (res: Parameters<typeof callerId>[0]) => ({ ownerId: callerId(res) });

  // UC4/UC5. Sending the same `operationId` twice never creates a duplicate.
  router.post("/businesses/:businessId/fiscal-years/:fiscalYearId/operations", async (req, res) => {
    const result = await container.createOperation.execute({ ...owner(res), ...input(createBody, req) });
    res.status(201).json(result);
  });

  router.put("/businesses/:businessId/operations/:operationId", async (req, res) => {
    res.json(await container.updateOperation.execute({ ...owner(res), ...input(operationBody, req) }));
  });

  router.post("/businesses/:businessId/operations/:operationId/cancel", async (req, res) => {
    res.json(await container.cancelOperation.execute({ ...owner(res), ...input(cancelOperationSchema, req) }));
  });

  router.get("/businesses/:businessId/operations/:operationId", async (req, res) => {
    res.json({ operation: await container.getOperation.execute({ ...owner(res), ...input(operationRefSchema, req) }) });
  });

  // A POST because the filter is a structured body: { filter?, limit?, offset? }.
  router.post("/businesses/:businessId/fiscal-years/:fiscalYearId/operations/search", async (req, res) => {
    const { limit, offset, ...rest } = input(listOperationsSchema, req);
    res.json(await container.listOperations.execute({ ...owner(res), ...rest, page: { limit, offset } }));
  });

  // UC14: push the changes made offline (applied in order, each one independent) and pull what changed.
  router.post("/businesses/:businessId/sync", async (req, res) => {
    res.json(await container.syncOperations.execute({ ...owner(res), ...input(syncOperationsSchema, req) }));
  });

  router.get("/businesses/:businessId/changes", async (req, res) => {
    res.json(
      await container.pullChanges.execute({
        ...owner(res),
        ...pullChangesSchema.parse({ ...req.query, ...req.params }),
      }),
    );
  });

  // UC6: ask for an upload URL, send the photo to it, then attach it to the operation.
  router.post("/receipts/upload-url", async (req, res) => {
    const { contentType } = input(receiptUploadSchema, req);
    res.status(201).json(await container.requestReceiptUpload.execute({ ...owner(res), contentType }));
  });

  router.post("/businesses/:businessId/operations/:operationId/receipts", async (req, res) => {
    res.status(201).json(await container.addReceipt.execute({ ...owner(res), ...input(addReceiptSchema, req) }));
  });

  router.delete("/businesses/:businessId/operations/:operationId/receipts/:receiptId", async (req, res) => {
    res.json(await container.removeReceipt.execute({ ...owner(res), ...input(removeReceiptSchema, req) }));
  });

  // UC8.
  router.get("/businesses/:businessId/fiscal-years/:fiscalYearId/dashboard", async (req, res) => {
    res.json(await container.getDashboard.execute({ ...owner(res), ...input(fiscalYearRefSchema, req) }));
  });

  // UC10: run the consistency checks (also updates the fiscal year status).
  router.post("/businesses/:businessId/fiscal-years/:fiscalYearId/checks", async (req, res) => {
    res.json(await container.runChecks.execute({ ...owner(res), ...input(fiscalYearRefSchema, req) }));
  });

  // UC11: alerts of the last run. `?includeResolved=true` also returns the fixed ones.
  router.get("/businesses/:businessId/fiscal-years/:fiscalYearId/alerts", async (req, res) => {
    const { includeResolved, ...ref } = alertsQuerySchema.parse({ ...req.query, ...req.params });
    res.json(
      await container.listAlerts.execute({ ...owner(res), ...ref, includeResolved: includeResolved === "true" }),
    );
  });

  // UC12: generate the preparatory DSF (the year must be READY), read it back, reopen or close the year.
  router.post("/businesses/:businessId/fiscal-years/:fiscalYearId/dsf", async (req, res) => {
    res.status(201).json(await container.generateDsf.execute({ ...owner(res), ...input(fiscalYearRefSchema, req) }));
  });

  router.get("/businesses/:businessId/fiscal-years/:fiscalYearId/dsf", async (req, res) => {
    res.json(await container.getDsf.execute({ ...owner(res), ...input(fiscalYearRefSchema, req) }));
  });

  // UC13: `{ "format": "PDF" | "EXCEL" }` -> a temporary download link to the generated file.
  router.post("/businesses/:businessId/fiscal-years/:fiscalYearId/dsf/export", async (req, res) => {
    res.json(await container.exportDsf.execute({ ...owner(res), ...input(exportDsfSchema, req) }));
  });

  router.post("/businesses/:businessId/fiscal-years/:fiscalYearId/reopen", async (req, res) => {
    res.json(await container.reopenFiscalYear.execute({ ...owner(res), ...input(fiscalYearRefSchema, req) }));
  });

  router.post("/businesses/:businessId/fiscal-years/:fiscalYearId/close", async (req, res) => {
    res.json(await container.closeFiscalYear.execute({ ...owner(res), ...input(fiscalYearRefSchema, req) }));
  });

  // UC9.
  router.get("/businesses/:businessId/categories", async (req, res) => {
    res.json(await container.listCategories.execute({ ...owner(res), ...input(businessIdSchema, req) }));
  });

  router.post("/businesses/:businessId/categories", async (req, res) => {
    res
      .status(201)
      .json(await container.createCategory.execute({ ...owner(res), ...input(createCategorySchema, req) }));
  });

  router.patch("/businesses/:businessId/categories/:categoryCode", async (req, res) => {
    res.json(await container.renameCategory.execute({ ...owner(res), ...input(renameCategorySchema, req) }));
  });

  router.post("/businesses/:businessId/categories/:categoryCode/archive", async (req, res) => {
    res.json(await container.archiveCategory.execute({ ...owner(res), ...input(categoryRefSchema, req) }));
  });

  return router;
}
