import express, { Express } from "express";
import helmet from "helmet";
import { TokenVerifier } from "../../application/ports/auth";
import { Container } from "../container";
import { authenticate } from "./authenticate";
import { ErrorLogger, errorHandler, notFoundHandler } from "./errors";
import { authRoutes } from "./routes/auth";
import { businessRoutes } from "./routes/business";
import { operationRoutes } from "./routes/operations";

export interface AppOptions {
  container: Container;
  tokens: TokenVerifier;
  log?: ErrorLogger;
  /** Per-IP limit on the public routes. On in production; tests switch it off. */
  limitPublicRoutes?: boolean;
}

/** Builds the Express application. Everything the API exposes is under `/v1`, plus `/health`. */
export function createApp(options: AppOptions): Express {
  const {
    container,
    tokens,
    log = (message, error) => console.error(message, error),
    limitPublicRoutes = true,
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
  v1.use("/auth", authRoutes(container, tokens, limitPublicRoutes));
  v1.use(authenticate(tokens));
  v1.use(businessRoutes(container));
  v1.use(operationRoutes(container));
  app.use("/v1", v1);

  app.use(notFoundHandler);
  app.use(errorHandler(log));
  return app;
}
