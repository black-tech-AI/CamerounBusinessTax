import { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { DomainError, DomainErrorKind } from "../../domain/shared/errors";

const STATUS: Record<DomainErrorKind, number> = {
  validation: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  precondition: 422,
  locked: 429,
  unavailable: 502,
};

/**
 * Every failure has the same body: `{ "error": { "code", "message", "field"?, ...details } }`.
 * `message` is a French sentence ready to display; `code` is stable and meant for the app's logic.
 */
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "ROUTE_NOT_FOUND", message: "Cette adresse n'existe pas" } });
};

export type ErrorLogger = (message: string, error: unknown) => void;

export const errorHandler =
  (log: ErrorLogger): ErrorRequestHandler =>
  (error, _req, res, _next) => {
    if (error instanceof DomainError) {
      if (error.kind === "locked" && typeof error.details.retryAfterSeconds === "number") {
        res.setHeader("Retry-After", String(error.details.retryAfterSeconds));
      }
      res.status(STATUS[error.kind]).json({ error: { ...error.details, code: error.code, message: error.message } });
      return;
    }

    if (error instanceof ZodError) {
      const issues = error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));
      res.status(400).json({
        error: {
          code: "INVALID_INPUT",
          message: "Les données envoyées sont incorrectes",
          field: issues[0]?.field ?? "",
          issues,
        },
      });
      return;
    }

    const status = (error as { status?: unknown }).status;
    if (status === 400 || status === 413) {
      const tooLarge = status === 413;
      res.status(status).json({
        error: {
          code: tooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON",
          message: tooLarge ? "La requête est trop volumineuse" : "La requête n'est pas un JSON valide",
        },
      });
      return;
    }

    // Unexpected: the details go to the server log only, never to the caller.
    log("Unexpected error", error);
    res.status(500).json({ error: { code: "INTERNAL", message: "Une erreur est survenue, réessayez plus tard" } });
  };
