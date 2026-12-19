import { validationError } from "../../../domain/shared/errors";
import { addReceipt, removeReceipt } from "../../../domain/operations/operation";
import { ALLOWED_RECEIPT_CONTENT_TYPES, buildReceipt, receiptFolder } from "../../../domain/operations/receipt";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { OperationRepository, ReceiptStorage } from "../../ports/operations";
import { Clock, IdGenerator } from "../../ports/system";
import { loadFiscalYear, loadOperation, markFiscalYearChanged, OperationResult } from "./support";

interface ReceiptDeps {
  businesses: BusinessRepository;
  fiscalYears: FiscalYearRepository;
  operations: OperationRepository;
  storage: ReceiptStorage;
  clock: Clock;
}

/**
 * UC6: attaches a receipt photo. The app uploads the photo to `users/{uid}/receipts/` first (with
 * the URL from `RequestReceiptUpload`); the type and size recorded here are the ones the storage
 * really holds, not what the app claims.
 */
export class AddReceipt {
  constructor(private readonly deps: ReceiptDeps) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    operationId: string;
    storagePath: string;
  }): Promise<OperationResult> {
    const { ownerId, businessId } = input;
    const { operations, storage, fiscalYears, clock } = this.deps;

    const operation = await loadOperation(operations, ownerId, businessId, input.operationId);
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, operation.fiscalYearId);

    const file = await storage.describe(input.storagePath);
    if (file === null) {
      throw validationError("RECEIPT_NOT_UPLOADED", "La photo n'a pas été envoyée, réessayez", {
        field: "storagePath",
      });
    }

    const now = clock.now();
    const receipt = buildReceipt({
      ownerId,
      storagePath: input.storagePath,
      contentType: file.contentType,
      sizeBytes: file.sizeBytes,
      now,
    });

    const updated = addReceipt(operation, receipt, { fiscalYear, now });
    if (updated === operation) return { operation, fiscalYearStatus: fiscalYear.status };

    await operations.save(ownerId, updated);
    const updatedYear = await markFiscalYearChanged(fiscalYears, ownerId, fiscalYear, now);
    return { operation: updated, fiscalYearStatus: updatedYear.status };
  }
}

/** Detaches a receipt and deletes its photo. */
export class RemoveReceipt {
  constructor(private readonly deps: ReceiptDeps) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    operationId: string;
    receiptId: string;
  }): Promise<OperationResult> {
    const { ownerId, businessId } = input;
    const { operations, storage, fiscalYears, clock } = this.deps;

    const operation = await loadOperation(operations, ownerId, businessId, input.operationId);
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, operation.fiscalYearId);

    const now = clock.now();
    const { operation: updated, removed } = removeReceipt(operation, input.receiptId, { fiscalYear, now });

    // The record is saved first: a photo left behind is harmless, a dangling record is not.
    await operations.save(ownerId, updated);
    await storage.remove(removed.storagePath);
    const updatedYear = await markFiscalYearChanged(fiscalYears, ownerId, fiscalYear, now);
    return { operation: updated, fiscalYearStatus: updatedYear.status };
  }
}

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** First step of UC6: a one-time URL to upload a photo into the owner's own folder. */
export class RequestReceiptUpload {
  constructor(private readonly deps: { storage: ReceiptStorage; ids: IdGenerator }) {}

  async execute(input: { ownerId: string; contentType: string }) {
    if (!ALLOWED_RECEIPT_CONTENT_TYPES.includes(input.contentType)) {
      throw validationError("INVALID_RECEIPT_TYPE", "Le justificatif doit être une photo JPEG, PNG ou WebP", {
        field: "contentType",
      });
    }
    const storagePath = `${receiptFolder(input.ownerId)}${this.deps.ids.next()}.${EXTENSIONS[input.contentType]}`;
    const target = await this.deps.storage.createUploadTarget(storagePath);
    return { storagePath, ...target };
  }
}
