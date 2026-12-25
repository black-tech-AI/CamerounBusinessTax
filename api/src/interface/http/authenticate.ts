import { RequestHandler, Response } from "express";
import { AccountControl } from "../../application/ports/accounts";
import { TokenVerifier } from "../../application/ports/auth";
import { accountSuspended } from "../../application/use-cases/auth/errors";
import { unauthenticatedError } from "../../domain/shared/errors";

/**
 * Protects a route: the caller must send `Authorization: Bearer <access token>`. The user id is
 * taken from the verified token, never from the body, the URL or any header the app controls.
 */
export const authenticate =
  (tokens: TokenVerifier): RequestHandler =>
  async (req, res, next) => {
    const header = req.header("authorization") ?? "";
    const match = /^Bearer (\S+)$/.exec(header);
    const userId = match ? await tokens.verify(match[1]) : null;
    if (userId === null) throw unauthenticatedError("AUTH_REQUIRED", "Connectez-vous pour continuer");
    res.locals.userId = userId;
    next();
  };

export const callerId = (res: Response): string => res.locals.userId as string;

/**
 * A suspended account (decision of an administrator, DECISIONS D55) can no longer use the API. Checked on
 * every request so that the suspension takes effect at once, whatever the lifetime of the access token.
 * Two things stay possible: signing out, and deleting one's own account (D40: only the user decides that).
 */
export const rejectSuspended =
  (accounts: AccountControl): RequestHandler =>
  async (req, res, next) => {
    if (req.method === "POST" && req.path === "/me/delete") return next();
    if ((await accounts.suspension(callerId(res))) !== null) throw accountSuspended();
    next();
  };
