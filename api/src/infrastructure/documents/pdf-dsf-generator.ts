import PDFDocument from "pdfkit";
import {
  formatAmount,
  formatDate,
  formatMonth,
  PAYMENT_METHOD_LABELS,
  RESULT_LABELS,
} from "../../domain/dsf/dsf-format";
import { DsfLine, DsfStatement } from "../../domain/dsf/dsf-statement";

const MARGIN = 50;
const PAGE_BOTTOM = 770;

/** Writes the PDF of a DSF statement with PDFKit. The mention is printed at the bottom of every page. */
export async function buildDsfPdf(statement: DsfStatement, options: { compress?: boolean } = {}): Promise<Uint8Array> {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    compress: options.compress ?? true,
    info: { Title: "DSF préparatoire", Author: "Cameroun Business Tax" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve) => doc.on("end", resolve));

  const width = doc.page.width - 2 * MARGIN;
  const ensureSpace = (height: number) => {
    if (doc.y + height > PAGE_BOTTOM) doc.addPage();
  };

  const heading = (text: string) => {
    ensureSpace(40);
    doc.moveDown(0.8).font("Helvetica-Bold").fontSize(12).fillColor("#0b3d2e").text(text).moveDown(0.3);
    doc.fillColor("black").font("Helvetica").fontSize(10);
  };

  /** One row: label on the left, value right-aligned in a column of `valueWidth` points. */
  const row = (label: string, value: string, bold = false, valueWidth = 130) => {
    ensureSpace(16);
    const y = doc.y;
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(10);
    doc.text(label, MARGIN, y, { width: width - valueWidth - 10 });
    doc.text(value, MARGIN + width - valueWidth, y, { width: valueWidth, align: "right" });
    doc.x = MARGIN; // the value text above leaves the cursor in the right-hand column
    doc.y = Math.max(doc.y, y + 14);
  };

  const lines = (items: readonly DsfLine[]) => {
    if (items.length === 0) row("Aucune opération", "0");
    for (const item of items) row(`${item.accountCode}  ${item.label}`, `${formatAmount(item.amount)} FCFA`);
  };

  const id = statement.identification;
  doc.font("Helvetica-Bold").fontSize(16).fillColor("#0b3d2e").text("DSF préparatoire", { align: "center" });
  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor("black")
    .text("Déclaration statistique et fiscale : état simplifié", { align: "center" });
  doc.moveDown(0.5);

  heading("Identification");
  row("Entreprise", id.businessName, false, 300);
  row("Numéro de contribuable", id.taxpayerNumber ?? "Non renseigné");
  row("Activité", id.activityType, false, 300);
  row("Régime", id.regime ?? "Non renseigné");
  row("Exercice", `du ${formatDate(id.startDate)} au ${formatDate(id.endDate)}`, false, 250);
  row("Généré le", formatDate(new Date(statement.generatedAt + 3_600_000).toISOString().slice(0, 10)));

  const income = statement.incomeStatement;
  heading("Compte de résultat simplifié");
  doc.font("Helvetica-Bold").text("Produits (ventes)");
  lines(income.revenue);
  row("Total des produits", `${formatAmount(income.totalRevenue)} FCFA`, true);
  doc.moveDown(0.4).font("Helvetica-Bold").text("Achats");
  lines(income.purchases);
  row("Total des achats", `${formatAmount(income.totalPurchases)} FCFA`, true);
  doc.moveDown(0.4).font("Helvetica-Bold").text("Charges (dépenses)");
  lines(income.expenses);
  row("Total des charges", `${formatAmount(income.totalExpenses)} FCFA`, true);
  doc.moveDown(0.4);
  row(`Résultat : ${RESULT_LABELS[income.resultType]}`, `${formatAmount(income.result)} FCFA`, true);

  heading("Trésorerie");
  row("Encaissements", `${formatAmount(statement.treasury.inflow)} FCFA`);
  row("Décaissements", `${formatAmount(statement.treasury.outflow)} FCFA`);
  row("Solde net", `${formatAmount(statement.treasury.net)} FCFA`, true);
  for (const method of statement.treasury.byPaymentMethod) {
    row(`  ${PAYMENT_METHOD_LABELS[method.paymentMethod] ?? method.paymentMethod}`, `${formatAmount(method.net)} FCFA`);
  }

  heading("Évolution mensuelle");
  for (const month of statement.monthly) {
    row(
      formatMonth(month.month),
      `ventes ${formatAmount(month.revenue)}   charges ${formatAmount(month.purchases + month.expenses)}   résultat ${formatAmount(month.result)}`,
      false,
      360,
    );
  }

  heading("Pièces justificatives");
  const docs = statement.supportingDocuments;
  row("Achats et dépenses", String(docs.operations));
  row("Avec justificatif", String(docs.withReceipt));
  row("Sans justificatif", String(docs.withoutReceipt));

  if (statement.openWarnings.length > 0) {
    heading("Points d'attention restants");
    for (const warning of statement.openWarnings) {
      ensureSpace(16);
      doc.font("Helvetica").fontSize(10).text(`• ${warning.message}`, MARGIN, doc.y, { width });
    }
  }

  // The mention and the page number go on every page, once all pages exist.
  const range = doc.bufferedPageRange();
  for (let index = 0; index < range.count; index += 1) {
    doc.switchToPage(range.start + index);
    doc.page.margins.bottom = 0; // otherwise text this low would open a new page
    doc.font("Helvetica-Oblique").fontSize(9).fillColor("#9b1c1c");
    doc.text(statement.mention, MARGIN, 800, { width: width - 60, lineBreak: false });
    doc
      .fillColor("black")
      .font("Helvetica")
      .text(`Page ${index + 1} / ${range.count}`, MARGIN + width - 60, 800, {
        width: 60,
        align: "right",
        lineBreak: false,
      });
  }

  doc.end();
  await finished;
  return new Uint8Array(Buffer.concat(chunks));
}
