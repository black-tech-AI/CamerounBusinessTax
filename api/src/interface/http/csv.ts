import { Response } from "express";

/**
 * CSV for spreadsheets opened in French locale (DECISIONS D57): `;` separator, UTF-8 with a byte-order mark,
 * CRLF line ends. Text typed by entrepreneurs (business names, products...) is neutralised against formula
 * injection: a cell that starts with = + - @ tab or CR gets a leading apostrophe.
 */
export interface CsvColumn<T> {
  readonly header: string;
  readonly value: (row: T) => string | number | boolean | null | undefined;
  /** Free text written by a user (not a phone number, id, date or amount): guarded against formulas. */
  readonly freeText?: boolean;
}

/** Hard ceiling of an export; beyond it the file is cut and the response says so. */
export const MAX_EXPORT_ROWS = 10_000;
const PAGE = 100;

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | boolean | null | undefined, freeText = false): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (freeText && FORMULA_START.test(text)) text = `'${text}`;
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv<T>(columns: readonly CsvColumn<T>[], rows: readonly T[]): string {
  const lines = [columns.map((c) => csvCell(c.header)).join(";")];
  for (const row of rows) lines.push(columns.map((c) => csvCell(c.value(row), c.freeText)).join(";"));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export const isoTime = (ms: number | null | undefined): string => (ms ? new Date(ms).toISOString() : "");

/** Reads every page of a listing, up to the ceiling. */
export async function collectRows<T>(
  fetchPage: (page: { limit: number; offset: number }) => Promise<{ items: T[]; total: number }>,
): Promise<{ rows: T[]; total: number; truncated: boolean }> {
  const rows: T[] = [];
  let total = 0;
  while (rows.length < MAX_EXPORT_ROWS) {
    const page = await fetchPage({ limit: PAGE, offset: rows.length });
    total = page.total;
    rows.push(...page.items);
    if (page.items.length < PAGE || rows.length >= total) break;
  }
  return { rows, total, truncated: total > rows.length };
}

export function sendCsv(res: Response, filename: string, body: string, truncated: boolean): void {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "no-store");
  if (truncated) res.setHeader("X-Export-Truncated", "true");
  res.send(body);
}
