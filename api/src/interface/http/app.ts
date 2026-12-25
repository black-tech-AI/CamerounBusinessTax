import express, { Express } from "express";
import helmet from "helmet";
import { TokenVerifier } from "../../application/ports/auth";
import { Container } from "../container";
import { adminCors } from "./admin-cors";
import { authenticate, rejectSuspended } from "./authenticate";
import { ErrorLogger, errorHandler, notFoundHandler } from "./errors";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { businessRoutes } from "./routes/business";
import { paymentCallbackRoutes, paymentRoutes } from "./routes/payments";
import { operationRoutes } from "./routes/operations";

export interface AppOptions {
  container: Container;
  tokens: TokenVerifier;
  log?: ErrorLogger;
  /** Per-IP limit on the public routes. On in production; tests switch it off. */
  limitPublicRoutes?: boolean;
  /** Origins of the admin web portal allowed by CORS on `/v1/admin` only. The mobile API never needs CORS. */
  adminAllowedOrigins?: readonly string[];
}

/** Builds the Express application. Everything the API exposes is under `/v1`, plus `/health`. */
export function createApp(options: AppOptions): Express {
  const {
    container,
    tokens,
    log = (message, error) => console.error(message, error),
    limitPublicRoutes = true,
    adminAllowedOrigins = [],
  } = options;
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // the host's proxy sets X-Forwarded-For
  app.use(helmet());
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  const v1 = express.Router();
  // The back-office has its own sessions (password + TOTP): mounted before the entrepreneurs' check.
  v1.use("/admin", adminCors(adminAllowedOrigins));
  v1.use(
    "/admin",
    container.admin
      ? adminRoutes(container.admin, log, limitPublicRoutes)
      : (_req, res) => {
          res
            .status(503)
            .json({ error: { code: "ADMIN_DISABLED", message: "Le portail d'administration n'est pas activé" } });
        },
  );
  v1.use("/payments/campay", paymentCallbackRoutes(container, limitPublicRoutes));
  v1.use("/auth", authRoutes(container, tokens, limitPublicRoutes));
  v1.use(authenticate(tokens));
  v1.use(rejectSuspended(container.accounts));
  v1.use(businessRoutes(container));
  v1.use(operationRoutes(container));
  v1.use(paymentRoutes(container));
  app.use("/v1", v1);

  app.use(notFoundHandler);
  app.use(errorHandler(log));
  return app;
}
