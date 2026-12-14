import { CreateBusiness } from "../../../src/application/use-cases/business/create-business";
import { ListFiscalYears, OpenFiscalYear } from "../../../src/application/use-cases/business/fiscal-years";
import { GetProfile } from "../../../src/application/use-cases/business/list-businesses";
import { SelectBusiness } from "../../../src/application/use-cases/business/select-business";
import { UpdateBusiness } from "../../../src/application/use-cases/business/update-business";
import { createUser } from "../../../src/domain/auth/user";
import { expectDomainErrorAsync } from "../../support/assertions";
import { NOW } from "../../support/factories";
import {
  FakeClock,
  InMemoryBusinesses,
  InMemoryFiscalYears,
  InMemoryUsers,
  SequentialIds,
} from "../../support/in-memory";

const OWNER = "owner-1";
const OTHER = "owner-2";

async function setup() {
  const users = new InMemoryUsers();
  const businesses = new InMemoryBusinesses();
  const fiscalYears = new InMemoryFiscalYears();
  const ids = new SequentialIds();
  const clock = new FakeClock();
  await users.save(createUser({ id: OWNER, phone: "+237650000001", now: NOW }));
  await users.save(createUser({ id: OTHER, phone: "+237650000002", now: NOW }));

  const deps = { users, businesses, fiscalYears, ids, clock };
  return {
    ...deps,
    create: new CreateBusiness(deps),
    update: new UpdateBusiness(deps),
    profile: new GetProfile(deps),
    select: new SelectBusiness(deps),
    openYear: new OpenFiscalYear(deps),
    listYears: new ListFiscalYears(deps),
  };
}

const shop = { name: "Boutique Ngozi", activityType: "Commerce" };

describe("CreateBusiness (UC15)", () => {
  it("creates the business with a first fiscal year starting 1 January of the current year", async () => {
    const { create, businesses, fiscalYears } = await setup();
    const { business, fiscalYear } = await create.execute({ ownerId: OWNER, business: shop });

    expect(business).toMatchObject({ ownerId: OWNER, name: "Boutique Ngozi", taxpayerNumber: null });
    expect(fiscalYear).toMatchObject({
      businessId: business.id,
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      status: "OPEN",
    });
    expect(await businesses.find(OWNER, business.id)).toEqual(business);
    expect(await fiscalYears.find(OWNER, business.id, fiscalYear.id)).toEqual(fiscalYear);
  });

  it("honours an explicit first fiscal year start", async () => {
    const { create } = await setup();
    const { fiscalYear } = await create.execute({ ownerId: OWNER, business: shop, firstFiscalYearStart: "2026-07-01" });
    expect(fiscalYear).toMatchObject({ startDate: "2026-07-01", endDate: "2027-06-30" });
  });

  it("makes the first business active and keeps the choice afterwards", async () => {
    const { create, users } = await setup();
    const first = await create.execute({ ownerId: OWNER, business: shop });
    expect(first.activeBusinessId).toBe(first.business.id);
    expect((await users.find(OWNER))?.activeBusinessId).toBe(first.business.id);

    const second = await create.execute({ ownerId: OWNER, business: { name: "Atelier", activityType: "Couture" } });
    expect(second.activeBusinessId).toBe(first.business.id);
  });

  it("refuses a name already used in the account, ignoring case and accents", async () => {
    const { create } = await setup();
    await create.execute({ ownerId: OWNER, business: { name: "Épicerie du Coin", activityType: "Commerce" } });
    const error = await expectDomainErrorAsync(
      () => create.execute({ ownerId: OWNER, business: { name: " epicerie  DU coin ", activityType: "Autre" } }),
      "BUSINESS_NAME_TAKEN",
    );
    expect(error.details).toEqual({ field: "name" });
  });

  it("allows the same name in another account", async () => {
    const { create } = await setup();
    await create.execute({ ownerId: OWNER, business: shop });
    await expect(create.execute({ ownerId: OTHER, business: shop })).resolves.toBeDefined();
  });

  it("stores nothing when the input is invalid", async () => {
    const { create, businesses, fiscalYears } = await setup();
    await expectDomainErrorAsync(
      () => create.execute({ ownerId: OWNER, business: { ...shop, name: " " } }),
      "REQUIRED_FIELD",
    );
    await expectDomainErrorAsync(
      () => create.execute({ ownerId: OWNER, business: shop, firstFiscalYearStart: "2026-02-30" }),
      "INVALID_DATE",
    );
    expect(businesses.store.size).toBe(0);
    expect(fiscalYears.store.size).toBe(0);
  });

  it("refuses an unknown account", async () => {
    const { create } = await setup();
    await expectDomainErrorAsync(() => create.execute({ ownerId: "ghost", business: shop }), "USER_NOT_FOUND");
  });
});

describe("UpdateBusiness", () => {
  it("changes only the given fields", async () => {
    const { create, update } = await setup();
    const { business } = await create.execute({
      ownerId: OWNER,
      business: { ...shop, taxpayerNumber: "M012345678901A", regime: "REAL" },
    });

    const renamed = await update.execute({ ownerId: OWNER, businessId: business.id, patch: { name: "Nouveau nom" } });
    expect(renamed).toMatchObject({ name: "Nouveau nom", taxpayerNumber: "M012345678901A", regime: "REAL" });

    const cleared = await update.execute({ ownerId: OWNER, businessId: business.id, patch: { regime: null } });
    expect(cleared.regime).toBeNull();
  });

  it("refuses a name used by another business but accepts re-saving its own", async () => {
    const { create, update } = await setup();
    const a = await create.execute({ ownerId: OWNER, business: shop });
    const b = await create.execute({ ownerId: OWNER, business: { name: "Atelier", activityType: "Couture" } });

    await expectDomainErrorAsync(
      () => update.execute({ ownerId: OWNER, businessId: b.business.id, patch: { name: "boutique NGOZI" } }),
      "BUSINESS_NAME_TAKEN",
    );
    await expect(
      update.execute({ ownerId: OWNER, businessId: a.business.id, patch: { name: "BOUTIQUE ngozi" } }),
    ).resolves.toBeDefined();
  });

  it("cannot reach another account's business", async () => {
    const { create, update } = await setup();
    const { business } = await create.execute({ ownerId: OWNER, business: shop });
    await expectDomainErrorAsync(
      () => update.execute({ ownerId: OTHER, businessId: business.id, patch: { name: "Pirate" } }),
      "BUSINESS_NOT_FOUND",
    );
  });

  it("validates the taxpayer number", async () => {
    const { create, update } = await setup();
    const { business } = await create.execute({ ownerId: OWNER, business: shop });
    await expectDomainErrorAsync(
      () => update.execute({ ownerId: OWNER, businessId: business.id, patch: { taxpayerNumber: "12" } }),
      "INVALID_TAXPAYER_NUMBER",
    );
  });
});

describe("GetProfile, SelectBusiness", () => {
  it("lists the businesses in creation order with the active one", async () => {
    const { create, clock, profile } = await setup();
    const a = await create.execute({ ownerId: OWNER, business: shop });
    clock.advance(1000);
    const b = await create.execute({ ownerId: OWNER, business: { name: "Atelier", activityType: "Couture" } });

    const result = await profile.execute({ userId: OWNER });
    expect(result.businesses.map((business) => business.id)).toEqual([a.business.id, b.business.id]);
    expect(result.activeBusinessId).toBe(a.business.id);
    expect(result.user.id).toBe(OWNER);
  });

  it("shows no active business before one exists or when the selection is dangling", async () => {
    const { profile, users } = await setup();
    expect((await profile.execute({ userId: OWNER })).activeBusinessId).toBeNull();

    const user = await users.find(OWNER);
    await users.save({ ...user!, activeBusinessId: "deleted" });
    expect((await profile.execute({ userId: OWNER })).activeBusinessId).toBeNull();
  });

  it("only shows the businesses of the account", async () => {
    const { create, profile } = await setup();
    await create.execute({ ownerId: OWNER, business: shop });
    expect((await profile.execute({ userId: OTHER })).businesses).toEqual([]);
  });

  it("refuses an unknown account", async () => {
    const { profile } = await setup();
    await expectDomainErrorAsync(() => profile.execute({ userId: "ghost" }), "USER_NOT_FOUND");
  });

  it("switches the active business and refuses a foreign or unknown one", async () => {
    const { create, select, users } = await setup();
    await create.execute({ ownerId: OWNER, business: shop });
    const b = await create.execute({ ownerId: OWNER, business: { name: "Atelier", activityType: "Couture" } });
    const foreign = await create.execute({ ownerId: OTHER, business: shop });

    expect(await select.execute({ ownerId: OWNER, businessId: b.business.id })).toEqual({
      activeBusinessId: b.business.id,
    });
    expect((await users.find(OWNER))?.activeBusinessId).toBe(b.business.id);

    await expectDomainErrorAsync(
      () => select.execute({ ownerId: OWNER, businessId: foreign.business.id }),
      "BUSINESS_NOT_FOUND",
    );
    await expectDomainErrorAsync(() => select.execute({ ownerId: OWNER, businessId: "nope" }), "BUSINESS_NOT_FOUND");
  });
});

describe("fiscal years (UC15)", () => {
  it("opens the next year the day after the latest one ends", async () => {
    const { create, openYear } = await setup();
    const { business } = await create.execute({ ownerId: OWNER, business: shop });
    const next = await openYear.execute({ ownerId: OWNER, businessId: business.id });
    expect(next).toMatchObject({ startDate: "2027-01-01", endDate: "2027-12-31", status: "OPEN" });
  });

  it("accepts an explicit start, including earlier years", async () => {
    const { create, openYear } = await setup();
    const { business } = await create.execute({ ownerId: OWNER, business: shop });
    const previous = await openYear.execute({ ownerId: OWNER, businessId: business.id, startDate: "2025-01-01" });
    expect(previous).toMatchObject({ startDate: "2025-01-01", endDate: "2025-12-31" });
  });

  it("refuses overlapping years", async () => {
    const { create, openYear } = await setup();
    const { business } = await create.execute({ ownerId: OWNER, business: shop });
    await expectDomainErrorAsync(
      () => openYear.execute({ ownerId: OWNER, businessId: business.id, startDate: "2026-06-01" }),
      "FISCAL_YEAR_OVERLAP",
    );
  });

  it("lists the years of a business, most recent first", async () => {
    const { create, openYear, listYears } = await setup();
    const { business } = await create.execute({ ownerId: OWNER, business: shop });
    await openYear.execute({ ownerId: OWNER, businessId: business.id });
    await openYear.execute({ ownerId: OWNER, businessId: business.id, startDate: "2025-01-01" });

    const years = await listYears.execute({ ownerId: OWNER, businessId: business.id });
    expect(years.map((year) => year.startDate)).toEqual(["2027-01-01", "2026-01-01", "2025-01-01"]);
  });

  it("does not expose the years of another account's business", async () => {
    const { create, openYear, listYears } = await setup();
    const { business } = await create.execute({ ownerId: OWNER, business: shop });
    await expectDomainErrorAsync(
      () => listYears.execute({ ownerId: OTHER, businessId: business.id }),
      "BUSINESS_NOT_FOUND",
    );
    await expectDomainErrorAsync(
      () => openYear.execute({ ownerId: OTHER, businessId: business.id }),
      "BUSINESS_NOT_FOUND",
    );
  });

  it("starts on 1 January of the current year when the business has no year left to follow", async () => {
    const { businesses, openYear } = await setup();
    const { createBusiness } = await import("../../../src/domain/business/business");
    const bare = createBusiness({ id: "bare", ownerId: OWNER, input: shop, now: NOW });
    await businesses.save(bare);
    expect(await openYear.execute({ ownerId: OWNER, businessId: "bare" })).toMatchObject({ startDate: "2026-01-01" });
  });
});
