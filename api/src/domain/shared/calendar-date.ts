import { validationError } from "./errors";

/** A calendar day written `YYYY-MM-DD`. Strings of this shape sort chronologically. */
export type CalendarDate = string;

const PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const DOUALA_OFFSET_MS = 60 * 60 * 1000; // Africa/Douala is UTC+1, no daylight saving time.

function parse(value: string): [number, number, number] | null {
  const match = PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  const isReal = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
  return isReal ? [year, month, day] : null;
}

const format = (date: Date): CalendarDate => date.toISOString().slice(0, 10);

export function isCalendarDate(value: unknown): value is CalendarDate {
  return typeof value === "string" && parse(value) !== null;
}

export function assertCalendarDate(value: unknown, field: string): CalendarDate {
  if (!isCalendarDate(value)) {
    throw validationError("INVALID_DATE", "Cette date n'est pas valide", { field });
  }
  return value;
}

export function addDays(value: CalendarDate, days: number): CalendarDate {
  const parts = parse(value);
  if (!parts) throw validationError("INVALID_DATE", "Cette date n'est pas valide");
  const [year, month, day] = parts;
  return format(new Date(Date.UTC(year, month - 1, day + days)));
}

/** Adds whole months; a day that does not exist in the target month is moved to its last day. */
export function addMonthsClamped(value: CalendarDate, months: number): CalendarDate {
  const parts = parse(value);
  if (!parts) throw validationError("INVALID_DATE", "Cette date n'est pas valide");
  const [year, month, day] = parts;
  const total = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = total % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return format(new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay))));
}

/** Last day of a 12-month fiscal year that starts on `start`. */
export function endOfTwelveMonths(start: CalendarDate): CalendarDate {
  return addDays(addMonthsClamped(start, 12), -1);
}

/** `YYYY-MM` of a date. */
export const monthKey = (value: CalendarDate): string => value.slice(0, 7);

/** Every `YYYY-MM` from the month of `start` to the month of `end`, inclusive. */
export function listMonthKeys(start: CalendarDate, end: CalendarDate): string[] {
  const keys: string[] = [];
  let cursor = `${monthKey(start)}-01`;
  const last = monthKey(end);
  while (monthKey(cursor) <= last) {
    keys.push(monthKey(cursor));
    cursor = addMonthsClamped(cursor, 1);
  }
  return keys;
}

export const isWithin = (date: CalendarDate, start: CalendarDate, end: CalendarDate): boolean =>
  date >= start && date <= end;

export const datesOverlap = (
  aStart: CalendarDate,
  aEnd: CalendarDate,
  bStart: CalendarDate,
  bEnd: CalendarDate,
): boolean => aStart <= bEnd && bStart <= aEnd;

/** Today's date in Cameroon for a timestamp in milliseconds. */
export const todayInDouala = (nowMs: number): CalendarDate => format(new Date(nowMs + DOUALA_OFFSET_MS));
