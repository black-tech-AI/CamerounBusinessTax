import { validationError } from "../../../domain/shared/errors";
import { AuditLog } from "../../ports/admin";

export const MAX_AUDIT_PAGE = 100;

/** Reads the audit journal, newest first. Reserved to the Super admin (checked by the route). */
export class ListAuditLog {
  constructor(private readonly deps: { audit: AuditLog }) {}

  async execute(input: { limit?: number; beforeId?: number }) {
    const limit = input.limit ?? 50;
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_AUDIT_PAGE) {
      throw validationError("INVALID_LIMIT", `La limite doit être comprise entre 1 et ${MAX_AUDIT_PAGE}`, {
        field: "limit",
      });
    }
    const entries = await this.deps.audit.list({ limit, beforeId: input.beforeId });
    return { entries, nextBeforeId: entries.length === limit ? entries[entries.length - 1].id : null };
  }
}
