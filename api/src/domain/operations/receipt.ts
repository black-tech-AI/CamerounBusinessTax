import { validationError } from "../shared/errors";

export interface Receipt {
  /** File name without its extension; unique inside the owner's receipt folder. */
  readonly id: string;
  /** Path of the photo in the receipts bucket: `users/{ownerId}/receipts/{id}.{ext}`. */
  readonly storagePath: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly addedAt: number;
}

export const ALLOWED_RECEIPT_CONTENT_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

export const receiptFolder = (ownerId: string): string => `users/${ownerId}/receipts/`;

/** Validates a photo the mobile app has already uploaded to its own folder. */
export function buildReceipt(params: {
  ownerId: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  now: number;
}): Receipt {
  const prefix = receiptFolder(params.ownerId);
  const fileName = params.storagePath.startsWith(prefix) ? params.storagePath.slice(prefix.length) : "";
  const match = /^([A-Za-z0-9_-]{8,64})\.(jpg|jpeg|png|webp)$/.exec(fileName);
  if (!match) {
    throw validationError("INVALID_RECEIPT_PATH", "Ce justificatif ne se trouve pas dans votre dossier", {
      field: "storagePath",
    });
  }
  if (!ALLOWED_RECEIPT_CONTENT_TYPES.includes(params.contentType)) {
    throw validationError("INVALID_RECEIPT_TYPE", "Le justificatif doit être une photo JPEG, PNG ou WebP", {
      field: "storagePath",
    });
  }
  if (!Number.isSafeInteger(params.sizeBytes) || params.sizeBytes <= 0 || params.sizeBytes > MAX_RECEIPT_BYTES) {
    throw validationError("RECEIPT_TOO_LARGE", "La photo ne doit pas dépasser 5 Mo", { field: "storagePath" });
  }
  return {
    id: match[1],
    storagePath: params.storagePath,
    contentType: params.contentType,
    sizeBytes: params.sizeBytes,
    addedAt: params.now,
  };
}
