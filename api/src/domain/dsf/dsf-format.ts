import { CalendarDate } from "../shared/calendar-date";
import { DsfStatement } from "./dsf-statement";

export const EXPORT_FORMATS = ["PDF", "EXCEL"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** `1234567` becomes `1 234 567`: a plain space, which every PDF font can print. */
export function formatAmount(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return sign + String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** `2026-03-05` becomes `05/03/2026`. */
export const formatDate = (date: CalendarDate): string =>
  `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

/** `2026-03` becomes `mars 2026`. */
export const formatMonth = (month: string): string => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

export const RESULT_LABELS = { PROFIT: "Bénéfice", LOSS: "Perte", BREAK_EVEN: "Résultat nul" } as const;

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  MTN_MOMO: "MTN Mobile Money",
  ORANGE_MONEY: "Orange Money",
  CASH: "Espèces",
};

/** Base of the exported file names, without extension: `DSF-2026-01-01-2026-12-31`. */
export const exportBaseName = (statement: DsfStatement): string =>
  `DSF-${statement.identification.startDate}-${statement.identification.endDate}`;

export const EXPORT_CONTENT_TYPES: Record<ExportFormat, string> = {
  PDF: "application/pdf",
  EXCEL: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export const EXPORT_EXTENSIONS: Record<ExportFormat, string> = { PDF: "pdf", EXCEL: "xlsx" };
