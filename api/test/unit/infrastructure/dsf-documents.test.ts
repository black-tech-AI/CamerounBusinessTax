import ExcelJS from "exceljs";
import { buildDsfExcel } from "../../../src/infrastructure/documents/excel-dsf-generator";
import { buildDsfPdf } from "../../../src/infrastructure/documents/pdf-dsf-generator";
import { DsfStatement } from "../../../src/domain/dsf/dsf-statement";
import { aStatement } from "../../support/statement";

/**
 * Text lines of an uncompressed PDF. PDFKit writes each line as `[<hex> kerning <hex> ...] TJ`,
 * the hex being Latin-1 text split wherever the font adjusts spacing: the pieces are joined back.
 */
function pdfText(bytes: Uint8Array): string[] {
  const raw = Buffer.from(bytes).toString("latin1");
  return [...raw.matchAll(/\[([^\]]*)\]\s*TJ/g)].map((line) =>
    [...line[1]!.matchAll(/<([0-9a-f]+)>/gi)].map((piece) => Buffer.from(piece[1]!, "hex").toString("latin1")).join(""),
  );
}

const pageCount = (bytes: Uint8Array): number =>
  (
    Buffer.from(bytes)
      .toString("latin1")
      .match(/\/Type \/Page\b/g) ?? []
  ).length;

describe("PDF of the DSF", () => {
  it("produces a real PDF file", async () => {
    const bytes = await buildDsfPdf(aStatement());
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("contains the identification, the amounts and the mention", async () => {
    const text = pdfText(await buildDsfPdf(aStatement(), { compress: false })).join("|");
    for (const expected of [
      "Boutique Ngo & Fils",
      "M012345678901A",
      "du 01/01/2026 au 31/12/2026",
      "1 250 000 FCFA",
      "500 000 FCFA",
      "-100 000 FCFA",
      "Document préparatoire, non transmis à l'administration",
    ]) {
      expect(text).toContain(expected);
    }
  });

  it("prints the mention on every page, however long the statement", async () => {
    const monthly = Array.from({ length: 12 }, (_, index) => ({
      month: `2026-${String(index + 1).padStart(2, "0")}`,
      revenue: 100_000,
      purchases: 40_000,
      expenses: 10_000,
      result: 50_000,
    }));
    const lines = Array.from({ length: 70 }, (_, index) => ({
      accountCode: String(600 + index),
      label: `Catégorie ${index}`,
      amount: 1000 * (index + 1),
    }));
    const long: DsfStatement = aStatement({
      monthly,
      incomeStatement: { ...aStatement().incomeStatement, expenses: lines },
    });
    const bytes = await buildDsfPdf(long, { compress: false });
    const pages = pageCount(bytes);
    const mentions = pdfText(bytes).filter((text) => text.includes("non transmis")).length;

    expect(pages).toBeGreaterThan(1);
    expect(mentions).toBe(pages);
  });

  it("states a missing taxpayer number instead of leaving a blank", async () => {
    const statement = aStatement();
    const text = pdfText(
      await buildDsfPdf(
        { ...statement, identification: { ...statement.identification, taxpayerNumber: null } },
        { compress: false },
      ),
    ).join("|");
    expect(text).toContain("Non renseigné");
  });
});

describe("Excel workbook of the DSF", () => {
  async function read(statement = aStatement()) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await buildDsfExcel(statement)) as unknown as ArrayBuffer);
    return workbook;
  }

  it("has the expected sheets, each starting with the title and the mention", async () => {
    const workbook = await read();
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Résumé",
      "Trésorerie",
      "Mensuel",
      "Justificatifs",
    ]);
    for (const sheet of workbook.worksheets) {
      expect(sheet.getCell("A2").value).toBe("Document préparatoire, non transmis à l'administration");
      expect(sheet.headerFooter.oddFooter).toContain("non transmis");
    }
  });

  it("stores amounts as numbers that add up", async () => {
    const summary = (await read()).getWorksheet("Résumé")!;
    const cells = new Map<string, number>();
    summary.eachRow((row) => {
      const label = String(row.getCell(2).value ?? "");
      if (typeof row.getCell(3).value === "number") cells.set(label, row.getCell(3).value as number);
    });
    expect(cells.get("Total des produits")).toBe(1_250_000);
    expect(cells.get("Total des achats")).toBe(700_000);
    expect(cells.get("Total des charges")).toBe(50_000);
    expect(cells.get("Résultat : Bénéfice")).toBe(500_000);
    expect(cells.get("Ventes de marchandises")).toBe(1_250_000);
  });

  it("lists the treasury by payment method and the months", async () => {
    const workbook = await read();
    const treasury = workbook.getWorksheet("Trésorerie")!;
    expect(treasury.getRow(5).getCell(1).value).toBe("MTN Mobile Money");
    expect(treasury.getRow(6).getCell(4).value).toBe(-100_000);
    const monthly = workbook.getWorksheet("Mensuel")!;
    expect(monthly.getRow(5).getCell(1).value).toBe("janvier 2026");
    expect(monthly.rowCount).toBe(6);
  });

  it("lists the open warnings", async () => {
    const notes = (await read()).getWorksheet("Justificatifs")!;
    const values: string[] = [];
    notes.eachRow((row) => values.push(String(row.getCell(1).value)));
    expect(values).toContain("L'achat « Grossiste » n'a pas de justificatif");
  });
});
