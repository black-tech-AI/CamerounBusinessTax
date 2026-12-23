import { RequestHandler } from "express";

/**
 * CORS for the back-office web portal only. A browser may call `/v1/admin` from an origin in the
 * allow-list; any other origin gets no CORS header and is blocked by the browser. Tokens travel in
 * the `Authorization` header (never cookies), so credentials are not enabled.
 */
export const adminCors =
  (allowedOrigins: readonly string[]): RequestHandler =>
  (req, res, next) => {
    const origin = req.header("origin");
    res.vary("Origin");
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Max-Age", "600");
        res.status(204).end();
        return;
      }
    }
    next();
  };
