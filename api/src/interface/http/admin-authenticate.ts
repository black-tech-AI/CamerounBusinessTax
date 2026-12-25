import { Request, RequestHandler, Response } from "express";
import { Admin, AdminRole, assertRole } from "../../domain/admin/admin";
import { unauthenticatedError } from "../../domain/shared/errors";
import { AdminContainer } from "../container";
import { ErrorLogger } from "./errors";

export const bearerToken = (header: string | undefined): string => {
  const match = /^Bearer (\S+)$/.exec(header ?? "");
  if (!match) throw unauthenticatedError("ADMIN_AUTH_REQUIRED", "Connectez-vous pour continuer");
  return match[1];
};

/**
 * Protects a back-office route: the caller needs an ACTIVE session (password + second factor).
 * The administrator is always derived from the session, never from anything the portal sends.
 * Every call is written to the audit journal once the response is out, with its status code.
 */
export const authenticateAdmin =
  (admin: AdminContainer, log: ErrorLogger): RequestHandler =>
  async (req, res, next) => {
    const { admin: current, tokenHash } = await admin.authenticate.execute(bearerToken(req.header("authorization")));
    const mount = req.baseUrl; // captured now: Express restores it before the response ends
    // Who was looked at: the URL parameters (noted by the route) and the search terms.
    // A read of personal data is traced too.
    const terms = searchTerms(req.query);
    res.locals.auditTargets = [] as string[];
    res.locals.auditDetails = {} as Record<string, unknown>;
    res.locals.admin = current;
    res.locals.adminTokenHash = tokenHash;
    res.on("finish", () => {
      admin.audit
        .record({
          adminId: current.id,
          adminEmail: current.email,
          action: `${req.method} ${mount}${req.route?.path ?? ""}`,
          outcome: res.statusCode < 400 ? "SUCCESS" : "FAILURE",
          statusCode: res.statusCode,
          ip: req.ip,
          ...auditTarget(
            res.locals.auditTargets as string[],
            terms,
            res.locals.auditDetails as Record<string, unknown>,
          ),
        })
        .catch((error: unknown) => log("Audit write failed", error));
    });
    next();
  };

/** Called by routes with the identifiers in the URL (known only once the route has matched). */
export const noteAuditTarget = (res: Response, value: string): void => {
  (res.locals.auditTargets as string[] | undefined)?.push(value);
};

const searchTerms = (query: Request["query"]): Record<string, string> =>
  Object.fromEntries(
    Object.entries(query)
      .filter((entry): entry is [string, string] => typeof entry[1] === "string")
      .map(([key, value]) => [key, value.slice(0, 100)]),
  );

/** `targetId` = the identifiers joined (owner/business/operation...), `details.query` = short search terms. */
function auditTarget(ids: readonly string[], terms: Record<string, string>, extra: Record<string, unknown>) {
  const details = { ...(Object.keys(terms).length > 0 ? { query: terms } : {}), ...extra };
  return {
    ...(ids.length > 0 ? { targetId: ids.join("/").slice(0, 300) } : {}),
    ...(Object.keys(details).length > 0 ? { details } : {}),
  };
}

/** Called by a route to add facts to the audit line of the current call (the reason of an action, say). */
export const noteAuditDetails = (res: Response, details: Record<string, unknown>): void => {
  Object.assign(res.locals.auditDetails as Record<string, unknown>, details);
};

export const requireRole =
  (...roles: AdminRole[]): RequestHandler =>
  (_req, res, next) => {
    assertRole(currentAdmin(res), roles);
    next();
  };

export const currentAdmin = (res: Response): Admin => res.locals.admin as Admin;
export const currentTokenHash = (res: Response): string => res.locals.adminTokenHash as string;
