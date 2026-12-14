import { RequestHandler, Response } from "express";
import { TokenVerifier } from "../../application/ports/auth";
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
