import { addDays, todayInDouala } from "../../../domain/shared/calendar-date";
import { assertNoOverlap, defaultStartDate, FiscalYear, openFiscalYear } from "../../../domain/business/fiscal-year";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { Clock, IdGenerator } from "../../ports/system";
import { requireBusiness } from "./business-access";

const newestFirst = (a: FiscalYear, b: FiscalYear): number => b.startDate.localeCompare(a.startDate);

/** UC15: the fiscal years of a business, most recent first. */
export class ListFiscalYears {
  constructor(private readonly deps: { businesses: BusinessRepository; fiscalYears: FiscalYearRepository }) {}

  async execute(input: { ownerId: string; businessId: string }): Promise<FiscalYear[]> {
    await requireBusiness(this.deps.businesses, input.ownerId, input.businessId);
    return (await this.deps.fiscalYears.list(input.ownerId, input.businessId)).sort(newestFirst);
  }
}

/**
 * UC15: opens a new 12-month fiscal year. Without a start date it begins the day after the latest
 * existing year ends, or on 1 January of the current year when there is none.
 */
export class OpenFiscalYear {
  constructor(
    private readonly deps: {
      businesses: BusinessRepository;
      fiscalYears: FiscalYearRepository;
      ids: IdGenerator;
      clock: Clock;
    },
  ) {}

  async execute(input: { ownerId: string; businessId: string; startDate?: string }): Promise<FiscalYear> {
    const { businesses, fiscalYears, ids, clock } = this.deps;
    await requireBusiness(businesses, input.ownerId, input.businessId);

    const existing = (await fiscalYears.list(input.ownerId, input.businessId)).sort(newestFirst);
    const now = clock.now();
    const startDate =
      input.startDate ??
      (existing.length > 0
        ? addDays(existing[0].endDate, 1)
        : defaultStartDate(Number(todayInDouala(now).slice(0, 4))));

    const fiscalYear = openFiscalYear({ id: ids.next(), businessId: input.businessId, startDate, now });
    assertNoOverlap(fiscalYear, existing);

    await fiscalYears.save(input.ownerId, fiscalYear);
    return fiscalYear;
  }
}
