import { Router } from "express";
import { Container } from "../../container";
import {
  createBusinessSchema,
  deleteAccountSchema,
  noInputSchema,
  openFiscalYearSchema,
  updateBusinessSchema,
  businessIdSchema,
} from "../../schemas";
import { callerId } from "../authenticate";
import { input } from "./helpers";

/** All routes here are already behind `authenticate`. */
export function businessRoutes(container: Container): Router {
  const router = Router();

  // UC15: the account, its businesses and the active one. Call it right after login.
  router.get("/me", async (req, res) => {
    input(noInputSchema, req);
    res.json(await container.getProfile.execute({ userId: callerId(res) }));
  });

  // Account deletion (Google Play requirement). A POST with the password, because DELETE bodies are not
  // reliably carried by every mobile HTTP client or proxy.
  router.post("/me/delete", async (req, res) => {
    const { password } = input(deleteAccountSchema, req);
    await container.deleteAccount.execute({ userId: callerId(res), password });
    res.json({ ok: true });
  });

  router.post("/businesses", async (req, res) => {
    const { firstFiscalYearStart, ...business } = input(createBusinessSchema, req);
    res
      .status(201)
      .json(await container.createBusiness.execute({ ownerId: callerId(res), business, firstFiscalYearStart }));
  });

  router.patch("/businesses/:businessId", async (req, res) => {
    const { businessId, ...patch } = input(updateBusinessSchema, req);
    res.json(await container.updateBusiness.execute({ ownerId: callerId(res), businessId, patch }));
  });

  router.post("/businesses/:businessId/select", async (req, res) => {
    const { businessId } = input(businessIdSchema, req);
    res.json(await container.selectBusiness.execute({ ownerId: callerId(res), businessId }));
  });

  router.get("/businesses/:businessId/fiscal-years", async (req, res) => {
    const { businessId } = input(businessIdSchema, req);
    res.json({ fiscalYears: await container.listFiscalYears.execute({ ownerId: callerId(res), businessId }) });
  });

  router.post("/businesses/:businessId/fiscal-years", async (req, res) => {
    res
      .status(201)
      .json(await container.openFiscalYear.execute({ ownerId: callerId(res), ...input(openFiscalYearSchema, req) }));
  });

  return router;
}
