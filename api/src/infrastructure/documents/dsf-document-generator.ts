import { DsfDocumentGenerator } from "../../application/ports/operations";
import { DsfStatement } from "../../domain/dsf/dsf-statement";
import { buildDsfExcel } from "./excel-dsf-generator";
import { buildDsfPdf } from "./pdf-dsf-generator";

/** PDFKit for the PDF, ExcelJS for the workbook: both run in this Node.js process. */
export class DsfDocuments implements DsfDocumentGenerator {
  pdf(statement: DsfStatement): Promise<Uint8Array> {
    return buildDsfPdf(statement);
  }
  excel(statement: DsfStatement): Promise<Uint8Array> {
    return buildDsfExcel(statement);
  }
}
