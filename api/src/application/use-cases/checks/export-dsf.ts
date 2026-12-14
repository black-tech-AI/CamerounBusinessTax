import { FiscalYearStatus, markExported } from "../../../domain/business/fiscal-year";
import { EXPORT_CONTENT_TYPES, EXPORT_EXTENSIONS, exportBaseName, ExportFormat } from "../../../domain/dsf/dsf-format";
import { notFoundError, preconditionError } from "../../../domain/shared/errors";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { DsfDocumentGenerator, DsfRepository, ExportStorage } from "../../ports/operations";
import { Clock } from "../../ports/system";
import { loadFiscalYear } from "../operations/support";

/** How long the download link stays valid. The app downloads the file right away. */
export const EXPORT_LINK_SECONDS = 600;

export interface ExportResult {
  fiscalYearStatus: FiscalYearStatus;
  format: ExportFormat;
  fileName: string;
  contentType: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

/**
 * UC13: produces the PDF or Excel file of the generated DSF, stores it privately and returns a
 * temporary download link. The files are built here from the stored statement: the app never
 * builds a document itself.
 */
export class ExportDsf {
  constructor(
    private readonly deps: {
      businesses: BusinessRepository;
      fiscalYears: FiscalYearRepository;
      dsf: DsfRepository;
      generator: DsfDocumentGenerator;
      storage: ExportStorage;
      clock: Clock;
    },
  ) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    fiscalYearId: string;
    format: ExportFormat;
  }): Promise<ExportResult> {
    const { dsf, generator, storage, fiscalYears, clock } = this.deps;
    const { ownerId, businessId, fiscalYearId, format } = input;
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, fiscalYearId);

    // A reopened year still holds its previous DSF, which is out of date: it must be generated again.
    if (fiscalYear.status !== "GENERATED" && fiscalYear.status !== "EXPORTED" && fiscalYear.status !== "CLOSED") {
      throw preconditionError("DSF_NOT_GENERATED", "Générez d'abord la DSF préparatoire");
    }
    const statement = await dsf.find(ownerId, businessId, fiscalYearId);
    if (statement === null) {
      throw notFoundError("DSF_NOT_FOUND", "La DSF de cet exercice n'a pas encore été générée");
    }

    const content = format === "PDF" ? await generator.pdf(statement) : await generator.excel(statement);
    const fileName = `${exportBaseName(statement)}.${EXPORT_EXTENSIONS[format]}`;
    const path = `users/${ownerId}/exports/${fiscalYearId}/${fileName}`;
    await storage.save(path, content, EXPORT_CONTENT_TYPES[format]);
    const downloadUrl = await storage.createDownloadUrl(path, EXPORT_LINK_SECONDS);

    const exported = fiscalYear.status === "CLOSED" ? fiscalYear : markExported(fiscalYear, clock.now());
    if (exported !== fiscalYear) await fiscalYears.save(ownerId, exported);

    return {
      fiscalYearStatus: exported.status,
      format,
      fileName,
      contentType: EXPORT_CONTENT_TYPES[format],
      downloadUrl,
      expiresInSeconds: EXPORT_LINK_SECONDS,
    };
  }
}
