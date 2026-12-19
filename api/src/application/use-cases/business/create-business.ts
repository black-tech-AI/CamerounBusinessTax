import { withActiveBusiness } from "../../../domain/auth/user";
import { Business, BusinessInput, createBusiness } from "../../../domain/business/business";
import { defaultStartDate, FiscalYear, openFiscalYear } from "../../../domain/business/fiscal-year";
import { todayInDouala } from "../../../domain/shared/calendar-date";
import { notFoundError } from "../../../domain/shared/errors";
import { UserRepository } from "../../ports/auth";
import { BusinessRepository, FiscalYearRepository } from "../../ports/business";
import { Clock, IdGenerator } from "../../ports/system";
import { assertNameAvailable } from "./business-access";

export interface CreateBusinessResult {
  business: Business;
  fiscalYear: FiscalYear;
  /** The business the person now works on: the new one if none was selected yet. */
  activeBusinessId: string;
}

/**
 * UC15: adds a business to the account. A first fiscal year is opened with it (1 January of the
 * current year unless another start is given) so that operations can be entered right away.
 */
export class CreateBusiness {
  constructor(
    private readonly deps: {
      businesses: BusinessRepository;
      fiscalYears: FiscalYearRepository;
      users: UserRepository;
      ids: IdGenerator;
      clock: Clock;
    },
  ) {}

  async execute(input: {
    ownerId: string;
    business: BusinessInput;
    firstFiscalYearStart?: string;
  }): Promise<CreateBusinessResult> {
    const { businesses, fiscalYears, users, ids, clock } = this.deps;
    const now = clock.now();

    const user = await users.find(input.ownerId);
    if (user === null) throw notFoundError("USER_NOT_FOUND", "Ce compte n'existe pas");

    const business = createBusiness({ id: ids.next(), ownerId: input.ownerId, input: input.business, now });
    assertNameAvailable(await businesses.list(input.ownerId), business.name);

    const currentYear = Number(todayInDouala(now).slice(0, 4));
    const fiscalYear = openFiscalYear({
      id: ids.next(),
      businessId: business.id,
      startDate: input.firstFiscalYearStart ?? defaultStartDate(currentYear),
      now,
    });

    await businesses.save(business);
    await fiscalYears.save(input.ownerId, fiscalYear);

    const activeBusinessId = user.activeBusinessId ?? business.id;
    if (user.activeBusinessId === null) await users.save(withActiveBusiness(user, business.id));

    return { business, fiscalYear, activeBusinessId };
  }
}
