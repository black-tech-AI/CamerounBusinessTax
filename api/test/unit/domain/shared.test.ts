import {
  assertAmount,
  assertNonNegativeAmount,
  assertQuantity,
  MAX_AMOUNT_XAF,
} from "../../../src/domain/shared/amount";
import {
  addDays,
  addMonthsClamped,
  assertCalendarDate,
  datesOverlap,
  endOfTwelveMonths,
  isCalendarDate,
  isWithin,
  listMonthKeys,
  monthKey,
  todayInDouala,
} from "../../../src/domain/shared/calendar-date";
import { normalizeText, optionalText, requiredText } from "../../../src/domain/shared/text";
import { expectDomainError } from "../../support/assertions";

describe("calendar dates", () => {
  it.each(["2026-01-01", "2024-02-29", "2100-12-31"])("accepts %s", (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  it.each([
    "2026-02-29",
    "2026-13-01",
    "2026-00-10",
    "26-01-01",
    "2026-1-1",
    "10/03/2026",
    "",
    "1999-12-31",
    "2101-01-01",
  ])("rejects %s", (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });

  it("rejects values that are not strings", () => {
    expect(isCalendarDate(20260101)).toBe(false);
    expect(isCalendarDate(null)).toBe(false);
    expectDomainError(() => assertCalendarDate(undefined, "date"), "INVALID_DATE");
  });

  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });

  it("adds months and clamps to the last day of the target month", () => {
    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2024-02-29", 12)).toBe("2025-02-28");
    expect(addMonthsClamped("2026-11-15", 3)).toBe("2027-02-15");
  });

  it("ends a 12-month fiscal year the day before its anniversary", () => {
    expect(endOfTwelveMonths("2026-01-01")).toBe("2026-12-31");
    expect(endOfTwelveMonths("2026-07-01")).toBe("2027-06-30");
    expect(endOfTwelveMonths("2024-02-29")).toBe("2025-02-27");
  });

  it("lists the months covered by a period", () => {
    const calendarYear = listMonthKeys("2026-01-01", "2026-12-31");
    expect(calendarYear).toHaveLength(12);
    expect(calendarYear[0]).toBe("2026-01");
    expect(calendarYear[11]).toBe("2026-12");

    expect(listMonthKeys("2026-07-01", "2027-06-30")).toHaveLength(12);
    // A year starting mid-month touches 13 calendar months.
    expect(listMonthKeys("2026-07-15", "2027-07-14")).toHaveLength(13);
  });

  it("extracts the month of a date", () => {
    expect(monthKey("2026-03-10")).toBe("2026-03");
  });

  it("checks containment and overlap with inclusive bounds", () => {
    expect(isWithin("2026-01-01", "2026-01-01", "2026-12-31")).toBe(true);
    expect(isWithin("2026-12-31", "2026-01-01", "2026-12-31")).toBe(true);
    expect(isWithin("2027-01-01", "2026-01-01", "2026-12-31")).toBe(false);

    expect(datesOverlap("2026-01-01", "2026-12-31", "2027-01-01", "2027-12-31")).toBe(false);
    expect(datesOverlap("2026-01-01", "2026-12-31", "2026-12-31", "2027-12-30")).toBe(true);
  });

  it("converts a timestamp to the Douala calendar day (UTC+1)", () => {
    expect(todayInDouala(Date.UTC(2026, 11, 31, 23, 30))).toBe("2027-01-01");
    expect(todayInDouala(Date.UTC(2026, 5, 15, 10, 0))).toBe("2026-06-15");
  });
});

describe("amounts", () => {
  it("accepts whole positive FCFA amounts", () => {
    expect(assertAmount(1, "amount")).toBe(1);
    expect(assertAmount(MAX_AMOUNT_XAF, "amount")).toBe(MAX_AMOUNT_XAF);
  });

  it.each([0, -5, 1.5, NaN, Infinity, MAX_AMOUNT_XAF + 1, "100", null, undefined])("rejects %p", (value) => {
    const error = expectDomainError(() => assertAmount(value, "amount"), "INVALID_AMOUNT");
    expect(error.details).toEqual({ field: "amount" });
  });

  it("allows zero only where a non-negative amount is expected", () => {
    expect(assertNonNegativeAmount(0, "amountReceived")).toBe(0);
    expectDomainError(() => assertNonNegativeAmount(-1, "amountReceived"), "INVALID_AMOUNT");
  });

  it("validates quantities", () => {
    expect(assertQuantity(3, "quantity")).toBe(3);
    expectDomainError(() => assertQuantity(0, "quantity"), "INVALID_QUANTITY");
    expectDomainError(() => assertQuantity(2.5, "quantity"), "INVALID_QUANTITY");
  });
});

describe("text helpers", () => {
  it("normalizes case, accents and spaces", () => {
    expect(normalizeText("  Épicerie   Générale ")).toBe("epicerie generale");
  });

  it("trims required text and rejects blank or too long values", () => {
    expect(requiredText("  riz  ", "product", 10)).toBe("riz");
    expectDomainError(() => requiredText("   ", "product", 10), "REQUIRED_FIELD");
    expectDomainError(() => requiredText(undefined, "product", 10), "REQUIRED_FIELD");
    expectDomainError(() => requiredText("x".repeat(11), "product", 10), "FIELD_TOO_LONG");
  });

  it("turns missing or blank optional text into null", () => {
    expect(optionalText(undefined, "note", 10)).toBeNull();
    expect(optionalText(null, "note", 10)).toBeNull();
    expect(optionalText("   ", "note", 10)).toBeNull();
    expect(optionalText(" ok ", "note", 10)).toBe("ok");
    expectDomainError(() => optionalText(42, "note", 10), "INVALID_TEXT");
    expectDomainError(() => optionalText("x".repeat(11), "note", 10), "FIELD_TOO_LONG");
  });
});
