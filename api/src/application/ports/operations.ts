import { DsfStatement } from "../../domain/dsf/dsf-statement";
import { Alert } from "../../domain/checks/alert";
import { CustomCategory } from "../../domain/operations/category";
import { Customer } from "../../domain/operations/customer";
import { Operation } from "../../domain/operations/operation";
import { ChangeCursor } from "../../domain/sync/change-cursor";

/** Every repository is scoped by owner and business: another account's data is unreachable. */
export interface OperationRepository {
  listByFiscalYear(ownerId: string, businessId: string, fiscalYearId: string): Promise<Operation[]>;
  find(ownerId: string, businessId: string, operationId: string): Promise<Operation | null>;
  save(ownerId: string, operation: Operation): Promise<void>;
  /** Operations of the business ordered by (modifiedAt, id), strictly after `after` (null = from the start). */
  listChangedSince(
    ownerId: string,
    businessId: string,
    after: ChangeCursor | null,
    limit: number,
  ): Promise<Operation[]>;
}

export interface CategoryRepository {
  /** Custom categories of the business, archived ones included. */
  listCustom(ownerId: string, businessId: string): Promise<CustomCategory[]>;
  find(ownerId: string, businessId: string, code: string): Promise<CustomCategory | null>;
  save(ownerId: string, category: CustomCategory): Promise<void>;
}

export interface CustomerRepository {
  list(ownerId: string, businessId: string): Promise<Customer[]>;
  save(ownerId: string, customer: Customer): Promise<void>;
}

export interface StoredFile {
  contentType: string;
  sizeBytes: number;
}

export interface UploadTarget {
  /** Where the app sends the photo (HTTP PUT with the image as body). Short-lived. */
  uploadUrl: string;
  /** Token to send along, as the provider requires. */
  token: string;
}

/** Photos of receipts, uploaded by the app into the owner's folder through a short-lived signed URL. */
export interface ReceiptStorage {
  /** Deletes every file under `folder` (used when an account is deleted). */
  removeFolder(folder: string): Promise<void>;
  /** A one-time URL for uploading a photo at `path`. */
  createUploadTarget(path: string): Promise<UploadTarget>;
  /** What is really stored at `path`, or null if there is no such file. */
  describe(path: string): Promise<StoredFile | null>;
  remove(path: string): Promise<void>;
}

/** Alerts found by the consistency checks, kept per fiscal year. */
export interface AlertRepository {
  list(ownerId: string, businessId: string, fiscalYearId: string): Promise<Alert[]>;
  /** Replaces all the alerts of the fiscal year with `alerts`, atomically. */
  replaceAll(ownerId: string, businessId: string, fiscalYearId: string, alerts: readonly Alert[]): Promise<void>;
}

/** The preparatory DSF generated for a fiscal year (one per year, replaced when generated again). */
export interface DsfRepository {
  find(ownerId: string, businessId: string, fiscalYearId: string): Promise<DsfStatement | null>;
  save(ownerId: string, businessId: string, fiscalYearId: string, statement: DsfStatement): Promise<void>;
}

/** Turns a DSF statement into files. Implemented with PDFKit and ExcelJS. */
export interface DsfDocumentGenerator {
  pdf(statement: DsfStatement): Promise<Uint8Array>;
  excel(statement: DsfStatement): Promise<Uint8Array>;
}

/** Private storage of the generated exports, handed out through short-lived download links. */
export interface ExportStorage {
  save(path: string, content: Uint8Array, contentType: string): Promise<void>;
  /** Deletes every file under `folder` (used when an account is deleted). */
  removeFolder(folder: string): Promise<void>;
  /** A temporary link to download the file at `path`. */
  createDownloadUrl(path: string, validForSeconds: number): Promise<string>;
}
