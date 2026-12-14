import { assertCalendarDate, CalendarDate, datesOverlap, endOfTwelveMonths } from "../shared/calendar-date";
import { conflictError, preconditionError } from "../shared/errors";

/**
 * Lifecycle of a fiscal year and of its DSF (diagram 5.2 of the design book):
 *
 *   OPEN -> IN_PREPARATION -> BLOCKED | READY -> GENERATED -> EXPORTED -> CLOSED
 *
 * Any change to an operation sends the year back to IN_PREPARATION (checks must be redone).
 */
export const FISCAL_YEAR_STATUSES = [
  "OPEN",
  "IN_PREPARATION",
  "BLOCKED",
  "READY",
  "GENERATED",
  "EXPORTED",
  "CLOSED",
] as const;
export type FiscalYearStatus = (typeof FISCAL_YEAR_STATUSES)[number];

export interface FiscalYear {
  readonly id: string;
  readonly businessId: string;
  readonly startDate: CalendarDate;
  readonly endDate: CalendarDate;
  readonly status: FiscalYearStatus;
  readonly createdAt: number;
  readonly modifiedAt: number;
  readonly closedAt: number | null;
}

/** Opens a fiscal year lasting 12 months from `startDate`. */
export function openFiscalYear(params: { id: string; businessId: string; startDate: string; now: number }): FiscalYear {
  const startDate = assertCalendarDate(params.startDate, "startDate");
  return {
    id: params.id,
    businessId: params.businessId,
    startDate,
    endDate: endOfTwelveMonths(startDate),
    status: "OPEN",
    createdAt: params.now,
    modifiedAt: params.now,
    closedAt: null,
  };
}

/** Default start of the fiscal year of a calendar year: 1 January. */
export const defaultStartDate = (year: number): CalendarDate => `${year}-01-01`;

export function assertNoOverlap(candidate: FiscalYear, existing: readonly FiscalYear[]): void {
  const clash = existing.find(
    (year) =>
      year.id !== candidate.id && datesOverlap(candidate.startDate, candidate.endDate, year.startDate, year.endDate),
  );
  if (clash) {
    throw conflictError("FISCAL_YEAR_OVERLAP", "Cet exercice chevauche un exercice déjà créé", {
      startDate: clash.startDate,
      endDate: clash.endDate,
    });
  }
}

const moveTo = (year: FiscalYear, status: FiscalYearStatus, now: number): FiscalYear => ({
  ...year,
  status,
  modifiedAt: now,
});

export function assertAcceptsOperations(year: FiscalYear): void {
  if (year.status === "CLOSED") {
    throw preconditionError("FISCAL_YEAR_CLOSED", "Cet exercice est clôturé et n'accepte plus d'opération");
  }
}

/** To call whenever an operation is created, modified or cancelled in this year. */
export function onOperationChanged(year: FiscalYear, now: number): FiscalYear {
  assertAcceptsOperations(year);
  return year.status === "IN_PREPARATION" ? year : moveTo(year, "IN_PREPARATION", now);
}

/**
 * Applies the outcome of the consistency checks. Once the DSF is generated, running the checks
 * again only reports alerts and leaves the status untouched.
 */
export function applyCheckResult(year: FiscalYear, blockingAlertCount: number, now: number): FiscalYear {
  switch (year.status) {
    case "OPEN":
      throw preconditionError("NO_OPERATIONS_TO_CHECK", "Ajoutez au moins une opération avant de lancer les contrôles");
    case "IN_PREPARATION":
    case "BLOCKED":
    case "READY": {
      const next: FiscalYearStatus = blockingAlertCount > 0 ? "BLOCKED" : "READY";
      return next === year.status ? year : moveTo(year, next, now);
    }
    default:
      return year;
  }
}

export const canGenerateDsf = (year: FiscalYear): boolean => year.status === "READY";

export function markGenerated(year: FiscalYear, now: number): FiscalYear {
  if (!canGenerateDsf(year)) {
    throw preconditionError(
      "DSF_NOT_READY",
      "Corrigez les alertes bloquantes et relancez les contrôles pour générer la DSF",
    );
  }
  return moveTo(year, "GENERATED", now);
}

/** Exporting again from EXPORTED is allowed (PDF then Excel, share twice). */
export function markExported(year: FiscalYear, now: number): FiscalYear {
  if (year.status === "EXPORTED") return year;
  if (year.status !== "GENERATED") {
    throw preconditionError("DSF_NOT_GENERATED", "Générez d'abord la DSF préparatoire");
  }
  return moveTo(year, "EXPORTED", now);
}

export function reopenFiscalYear(year: FiscalYear, now: number): FiscalYear {
  if (year.status !== "GENERATED" && year.status !== "EXPORTED") {
    throw preconditionError("REOPEN_NOT_ALLOWED", "Seule une DSF déjà générée peut être rouverte pour correction");
  }
  return moveTo(year, "IN_PREPARATION", now);
}

export function closeFiscalYear(year: FiscalYear, now: number): FiscalYear {
  if (year.status !== "EXPORTED") {
    throw preconditionError("EXPORT_REQUIRED_BEFORE_CLOSING", "Exportez la DSF avant de clôturer l'exercice");
  }
  return { ...moveTo(year, "CLOSED", now), closedAt: now };
}
