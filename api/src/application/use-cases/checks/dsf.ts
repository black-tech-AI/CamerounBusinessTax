import {
  applyCheckResult,
  closeFiscalYear,
  FiscalYearStatus,
  markGenerated,
  reopenFiscalYear,
} from "../../../domain/business/fiscal-year";
import { countOpenBlocking } from "../../../domain/checks/alert";
import { reconcileAlerts, runConsistencyChecks } from "../../../domain/checks/consistency-checks";
import { buildDsfStatement, DsfStatement } from "../../../domain/dsf/dsf-statement";
import { allCategories } from "../../../domain/operations/category";
import { notFoundError, preconditionError } from "../../../domain/shared/errors";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { AlertRepository, CategoryRepository, DsfRepository, OperationRepository } from "../../ports/operations";
import { Clock } from "../../ports/system";
import { requireBusiness } from "../business/business-access";
import { loadFiscalYear } from "../operations/support";

interface YearRef {
  ownerId: string;
  businessId: string;
  fiscalYearId: string;
}

/**
 * UC12: generates the preparatory DSF of a fiscal year that is READY.
 * The checks are run again first: the business may have changed since the last run (for example its
 * taxpayer number removed), and a DSF must never be built on stale results.
 */
export class GenerateDsf {
  constructor(
    private readonly deps: {
      businesses: BusinessRepository;
      fiscalYears: FiscalYearRepository;
      operations: OperationRepository;
      categories: CategoryRepository;
      alerts: AlertRepository;
      dsf: DsfRepository;
      clock: Clock;
    },
  ) {}

  async execute(input: YearRef): Promise<{ fiscalYearStatus: FiscalYearStatus; statement: DsfStatement }> {
    const { businesses, fiscalYears, operations, categories, alerts, dsf, clock } = this.deps;
    const { ownerId, businessId, fiscalYearId } = input;
    const business = await requireBusiness(businesses, ownerId, businessId);
    const fiscalYear = await loadFiscalYear(this.deps, ownerId, businessId, fiscalYearId);
    const now = clock.now();

    const yearOperations = await operations.listByFiscalYear(ownerId, businessId, fiscalYearId);
    const fresh = reconcileAlerts({
      fiscalYearId,
      existing: await alerts.list(ownerId, businessId, fiscalYearId),
      findings: runConsistencyChecks({ business, operations: yearOperations }),
      now,
    });

    if (fiscalYear.status === "READY" && countOpenBlocking(fresh) > 0) {
      // The year was READY but a problem appeared since: record it and send the year back.
      await alerts.replaceAll(ownerId, businessId, fiscalYearId, fresh);
      await fiscalYears.save(ownerId, applyCheckResult(fiscalYear, countOpenBlocking(fresh), now));
      throw preconditionError("BLOCKING_ALERTS_OPEN", "Corrigez les alertes bloquantes pour continuer");
    }

    const generated = markGenerated(fiscalYear, now); // refuses unless the year is READY
    const statement = buildDsfStatement({
      business,
      fiscalYear,
      operations: yearOperations,
      categories: allCategories(await categories.listCustom(ownerId, businessId)),
      alerts: fresh,
      generatedAt: now,
    });

    await alerts.replaceAll(ownerId, businessId, fiscalYearId, fresh);
    await dsf.save(ownerId, businessId, fiscalYearId, statement);
    await fiscalYears.save(ownerId, generated);
    return { fiscalYearStatus: generated.status, statement };
  }
}

/** The DSF generated for the fiscal year, exactly as it was when generated. */
export class GetDsf {
  constructor(
    private readonly deps: { businesses: BusinessRepository; fiscalYears: FiscalYearRepository; dsf: DsfRepository },
  ) {}

  async execute(input: YearRef): Promise<{ fiscalYearStatus: FiscalYearStatus; statement: DsfStatement }> {
    const fiscalYear = await loadFiscalYear(this.deps, input.ownerId, input.businessId, input.fiscalYearId);
    const statement = await this.deps.dsf.find(input.ownerId, input.businessId, input.fiscalYearId);
    if (statement === null) {
      throw notFoundError("DSF_NOT_FOUND", "La DSF de cet exercice n'a pas encore été générée");
    }
    return { fiscalYearStatus: fiscalYear.status, statement };
  }
}

/** Sends a generated or exported year back to preparation so it can be corrected. */
export class ReopenFiscalYear {
  constructor(
    private readonly deps: { businesses: BusinessRepository; fiscalYears: FiscalYearRepository; clock: Clock },
  ) {}

  async execute(input: YearRef): Promise<{ fiscalYearStatus: FiscalYearStatus }> {
    const year = await loadFiscalYear(this.deps, input.ownerId, input.businessId, input.fiscalYearId);
    const next = reopenFiscalYear(year, this.deps.clock.now());
    await this.deps.fiscalYears.save(input.ownerId, next);
    return { fiscalYearStatus: next.status };
  }
}

/** Closes an exported year: it no longer accepts operations. */
export class CloseFiscalYear {
  constructor(
    private readonly deps: { businesses: BusinessRepository; fiscalYears: FiscalYearRepository; clock: Clock },
  ) {}

  async execute(input: YearRef): Promise<{ fiscalYearStatus: FiscalYearStatus }> {
    const year = await loadFiscalYear(this.deps, input.ownerId, input.businessId, input.fiscalYearId);
    const next = closeFiscalYear(year, this.deps.clock.now());
    await this.deps.fiscalYears.save(input.ownerId, next);
    return { fiscalYearStatus: next.status };
  }
}
