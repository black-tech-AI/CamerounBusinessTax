import ExcelJS from "exceljs";
import { formatDate, formatMonth, PAYMENT_METHOD_LABELS, RESULT_LABELS } from "../../domain/dsf/dsf-format";
import { DsfStatement } from "../../domain/dsf/dsf-statement";

const AMOUNT_FORMAT = '#,##0" FCFA";-#,##0" FCFA"';
const GREEN = "FF0B3D2E";

function prepare(sheet: ExcelJS.Worksheet, statement: DsfStatement, title: string, columns: number[]): void {
  columns.forEach((width, index) => (sheet.getColumn(index + 1).width = width));
  sheet.addRow([title]).font = { bold: true, size: 14, color: { argb: GREEN } };
  const mention = sheet.addRow([statement.mention]);
  mention.font = { italic: true, color: { argb: "FF9B1C1C" } };
  sheet.addRow([]);
  // Printed on every page as well.
  sheet.headerFooter.oddFooter = `&L${statement.mention}&RPage &P / &N`;
  sheet.pageSetup = { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

function header(sheet: ExcelJS.Worksheet, labels: string[]): void {
  const row = sheet.addRow(labels);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREEN } };
}

/** Writes the Excel workbook of a DSF statement with ExcelJS. Amounts are real numbers, not text. */
export async function buildDsfExcel(statement: DsfStatement): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Cameroun Business Tax";
  workbook.title = "DSF préparatoire";
  const id = statement.identification;
  const income = statement.incomeStatement;

  const summary = workbook.addWorksheet("Résumé");
  prepare(summary, statement, "DSF préparatoire", [34, 40, 22]);
  for (const [label, value] of [
    ["Entreprise", id.businessName],
    ["Numéro de contribuable", id.taxpayerNumber ?? "Non renseigné"],
    ["Activité", id.activityType],
    ["Régime", id.regime ?? "Non renseigné"],
    ["Exercice", `du ${formatDate(id.startDate)} au ${formatDate(id.endDate)}`],
  ]) {
    summary.addRow([label, value]).getCell(1).font = { bold: true };
  }
  summary.addRow([]);
  header(summary, ["Compte", "Libellé", "Montant"]);
  const section = (title: string, items: typeof income.revenue, total: number, totalLabel: string) => {
    summary.addRow([title]).font = { bold: true };
    for (const item of items) {
      const row = summary.addRow([item.accountCode, item.label, item.amount]);
      row.getCell(3).numFmt = AMOUNT_FORMAT;
    }
    const totalRow = summary.addRow(["", totalLabel, total]);
    totalRow.font = { bold: true };
    totalRow.getCell(3).numFmt = AMOUNT_FORMAT;
  };
  section("Produits (ventes)", income.revenue, income.totalRevenue, "Total des produits");
  section("Achats", income.purchases, income.totalPurchases, "Total des achats");
  section("Charges (dépenses)", income.expenses, income.totalExpenses, "Total des charges");
  const result = summary.addRow(["", `Résultat : ${RESULT_LABELS[income.resultType]}`, income.result]);
  result.font = { bold: true };
  result.getCell(3).numFmt = AMOUNT_FORMAT;

  const treasury = workbook.addWorksheet("Trésorerie");
  prepare(treasury, statement, "Trésorerie", [28, 20, 20, 20]);
  header(treasury, ["Moyen de paiement", "Encaissements", "Décaissements", "Solde net"]);
  for (const method of statement.treasury.byPaymentMethod) {
    treasury.addRow([
      PAYMENT_METHOD_LABELS[method.paymentMethod] ?? method.paymentMethod,
      method.inflow,
      method.outflow,
      method.net,
    ]);
  }
  const total = treasury.addRow([
    "Total",
    statement.treasury.inflow,
    statement.treasury.outflow,
    statement.treasury.net,
  ]);
  total.font = { bold: true };
  treasury.eachRow((row, number) => {
    if (number > 4) [2, 3, 4].forEach((column) => (row.getCell(column).numFmt = AMOUNT_FORMAT));
  });

  const monthly = workbook.addWorksheet("Mensuel");
  prepare(monthly, statement, "Évolution mensuelle", [22, 18, 18, 18, 18]);
  header(monthly, ["Mois", "Ventes", "Achats", "Dépenses", "Résultat"]);
  for (const month of statement.monthly) {
    const row = monthly.addRow([
      formatMonth(month.month),
      month.revenue,
      month.purchases,
      month.expenses,
      month.result,
    ]);
    [2, 3, 4, 5].forEach((column) => (row.getCell(column).numFmt = AMOUNT_FORMAT));
  }

  const notes = workbook.addWorksheet("Justificatifs");
  prepare(notes, statement, "Pièces justificatives et points d'attention", [60, 16]);
  header(notes, ["Indicateur", "Valeur"]);
  notes.addRow(["Achats et dépenses", statement.supportingDocuments.operations]);
  notes.addRow(["Avec justificatif", statement.supportingDocuments.withReceipt]);
  notes.addRow(["Sans justificatif", statement.supportingDocuments.withoutReceipt]);
  if (statement.openWarnings.length > 0) {
    notes.addRow([]);
    header(notes, ["Point d'attention", ""]);
    for (const warning of statement.openWarnings) notes.addRow([warning.message]);
  }

  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
