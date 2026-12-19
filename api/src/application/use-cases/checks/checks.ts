import { applyCheckResult, FiscalYearStatus } from "../../../domain/business/fiscal-year";
import { Alert, countOpenBlocking, openAlerts } from "../../../domain/checks/alert";
import { reconcileAlerts, runConsistencyChecks } from "../../../domain/checks/consistency-checks";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { AlertRepository, OperationRepository } from "../../ports/operations";
import { Clock } from "../../ports/system";
import { requireBusiness } from "../business/business-access";
import { loadFiscalYear } from "../operations/support";

export interface AlertSummary {
  blocking: number;
  warnings: number;
}

export interface ChecksResult {
  fiscalYearStatus: FiscalYearStatus;
  summary: AlertSummary;
  /** Open alerts, blocking ones first. */
  alerts: Alert[];
}

const summarize = (alerts: readonly Alert[]): AlertSummary => {
  const open = openAlerts(alerts);
  return { blocking: countOpenBlocking(alerts), warnings: open.length - countOpenBlocking(alerts) };
};

const blockingFirst = (alerts: readonly Alert[]): Alert[] =>
  [...alerts].sort(
    (a, b) =>
      Number(b.severity === "BLOCKING") - Number(a.severity === "BLOCKING") ||
      a.code.localeCompare(b.code) ||
      a.key.localeCompare(b.key),
  );

/**
 * UC10: runs the consistency checks on a fiscal year, updates its alerts (problems that
 * disappeared are marked resolved) and moves the year to BLOCKED or READY.
 */
export class RunChecks {
  constructor(
    private readonly deps: {
      businesses: BusinessRepository;
      fiscalYears: FiscalYearRepository;
      operations: OperationRepository;
      alerts: AlertRepository;
      clock: Clock;
    },
  ) {}

  async execute(input: { ownerId: string; businessId: string; fiscalYearId: string }): Promise<ChecksResult> {
    const { businesses, fiscalYears, operations, alerts, clock } = this.deps;
    const { ownerId, businessId, fiscalYearId } = input;
    const business = await requireBusiness(businesses, ownerId, businessId);
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, fiscalYearId);
    const now = clock.now();

    const findings = runConsistencyChecks({
      business,
      operations: await operations.listByFiscalYear(ownerId, businessId, fiscalYearId),
    });
    const merged = reconcileAlerts({
      fiscalYearId,
      existing: await alerts.list(ownerId, businessId, fiscalYearId),
      findings,
      now,
    });

    // Decided first: an empty year is refused before anything is written.
    const next = applyCheckResult(fiscalYear, countOpenBlocking(merged), now);
    await alerts.replaceAll(ownerId, businessId, fiscalYearId, merged);
    if (next !== fiscalYear) await fiscalYears.save(ownerId, next);

    return { fiscalYearStatus: next.status, summary: summarize(merged), alerts: blockingFirst(openAlerts(merged)) };
  }
}

/** UC11: the alerts recorded by the last run of the checks. */
export class ListAlerts {
  constructor(
    private readonly deps: {
      businesses: BusinessRepository;
      fiscalYears: FiscalYearRepository;
      alerts: AlertRepository;
    },
  ) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    fiscalYearId: string;
    includeResolved?: boolean;
  }): Promise<{ summary: AlertSummary; alerts: Alert[] }> {
    const { ownerId, businessId, fiscalYearId } = input;
    await loadFiscalYear(this.deps, ownerId, businessId, fiscalYearId);
    const all = await this.deps.alerts.list(ownerId, businessId, fiscalYearId);
    return {
      summary: summarize(all),
      alerts: blockingFirst(input.includeResolved === true ? all : openAlerts(all)),
    };
  }
}
