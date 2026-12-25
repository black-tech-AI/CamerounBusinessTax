import { AccountStatus, accountStatus } from "../../../domain/admin/account";
import { allCategories, SYSTEM_CATEGORIES } from "../../../domain/operations/category";
import { FiscalYear } from "../../../domain/business/fiscal-year";
import { Operation } from "../../../domain/operations/operation";
import { computeDashboard } from "../../../domain/reporting/dashboard";
import { notFoundError, validationError } from "../../../domain/shared/errors";
import {
  AdminDirectory,
  BusinessRow,
  FiscalYearRow,
  OperationFilter,
  OperationRow,
  PageRequest,
  PaymentRow,
} from "../../ports/admin-directory";
import { FiscalYearRepository } from "../../ports/business";
import { CategoryRepository, OperationRepository } from "../../ports/operations";
import { Clock } from "../../ports/system";
import { AlertSeverity } from "../../../domain/checks/alert";
import { FiscalYearStatus } from "../../../domain/business/fiscal-year";
import { PaymentStatus } from "../../../domain/payments/payment-request";

/**
 * Back-office consultation (DECISIONS D54). Every use case here is read-only: the portal looks at the
 * entrepreneurs' data, it never changes it. Authorization (role) is checked by the routes; audit is
 * written by the authentication middleware.
 */

type Deps = { directory: AdminDirectory; clock: Clock };

const SYSTEM_LABELS = new Map(SYSTEM_CATEGORIES.map((category) => [category.code, category.label]));
const categoryLabel = (code: string | null): string | null =>
  code === null ? null : (SYSTEM_LABELS.get(code) ?? null);

export type UserStatus = AccountStatus;
const statusOf = (row: { lockedUntil: number | null; suspendedAt: number | null }, now: number): UserStatus =>
  accountStatus({ ...row, now });

/** Keeps only the country code and the last three digits: enough for support to recognise a number. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 6) return "***";
  return `+${digits.slice(0, 3)} *** ${digits.slice(-3)}`;
}

export class AdminListUsers {
  constructor(private readonly deps: Deps) {}

  async execute(input: {
    search?: string;
    status?: UserStatus;
    preset?: "locked" | "suspended" | "signup_7d";
    sort?: "createdAt" | "businesses";
    page: PageRequest;
  }) {
    const now = this.deps.clock.now();
    const status = input.preset === "locked" ? "LOCKED" : input.preset === "suspended" ? "SUSPENDED" : input.status;
    const [page, counts] = await Promise.all([
      this.deps.directory.listUsers(
        {
          search: input.search,
          status,
          signedUpLast7Days: input.preset === "signup_7d",
          sort: input.sort ?? "createdAt",
          now,
        },
        input.page,
      ),
      this.deps.directory.countUsersByStatus(now),
    ]);
    return {
      ...page,
      counts,
      items: page.items.map(({ lockedUntil, suspendedAt, ...row }) => ({
        ...row,
        status: statusOf({ lockedUntil, suspendedAt }, now),
      })),
    };
  }
}

export class AdminGetUser {
  constructor(private readonly deps: Deps) {}

  async execute(input: { userId: string }) {
    const now = this.deps.clock.now();
    const user = await this.deps.directory.findUser(input.userId);
    if (user === null) throw notFoundError("USER_NOT_FOUND", "Ce compte n'existe pas");
    const businesses = await this.deps.directory.listBusinesses({ ownerId: user.id }, { limit: 100, offset: 0 });
    const { lockedUntil, suspendedAt, suspension, ...rest } = user;
    const status = statusOf({ lockedUntil, suspendedAt }, now);
    return {
      user: { ...rest, status, lockedUntil: status === "LOCKED" ? lockedUntil : null, suspension },
      businesses: businesses.items,
    };
  }
}

export class AdminListBusinesses {
  constructor(private readonly deps: Deps) {}

  execute(input: { search?: string; regime?: string; ownerId?: string; page: PageRequest }) {
    return this.deps.directory.listBusinesses(
      { search: input.search, regime: input.regime, ownerId: input.ownerId },
      input.page,
    );
  }
}

export class AdminGetBusiness {
  constructor(
    private readonly deps: Deps & {
      fiscalYears: FiscalYearRepository;
      operations: OperationRepository;
      categories: CategoryRepository;
    },
  ) {}

  async execute(input: { ownerId: string; businessId: string }) {
    const { directory, fiscalYears, operations, categories } = this.deps;
    const business: BusinessRow | null = await directory.findBusiness(input.ownerId, input.businessId);
    if (business === null) throw notFoundError("BUSINESS_NOT_FOUND", "Cette entreprise n'existe pas");

    const [years, alerts] = await Promise.all([
      directory.listFiscalYears({ ownerId: input.ownerId, businessId: input.businessId }, { limit: 100, offset: 0 }),
      directory.openAlertsOf(input.ownerId, input.businessId),
    ]);

    // Totals of the current year, computed with the very rules of the entrepreneur's dashboard.
    const current = currentYear(await fiscalYears.list(input.ownerId, input.businessId));
    let currentYearTotals = null;
    if (current !== null) {
      const [yearOperations, customs] = await Promise.all([
        operations.listByFiscalYear(input.ownerId, input.businessId, current.id),
        categories.listCustom(input.ownerId, input.businessId),
      ]);
      const dashboard = computeDashboard({
        fiscalYear: current,
        operations: yearOperations,
        categories: allCategories(customs),
      });
      currentYearTotals = {
        fiscalYearId: current.id,
        startDate: current.startDate,
        endDate: current.endDate,
        status: current.status,
        ...dashboard.totals,
        counts: dashboard.counts,
      };
    }
    return { business, fiscalYears: years.items, openAlerts: alerts, currentYearTotals };
  }
}

/** The year being worked on: the latest not-closed one, else the latest of all. */
function currentYear(years: readonly FiscalYear[]): FiscalYear | null {
  const sorted = [...years].sort((a, b) => b.startDate.localeCompare(a.startDate));
  return sorted.find((year) => year.status !== "CLOSED") ?? sorted[0] ?? null;
}

export class AdminListFiscalYears {
  constructor(private readonly deps: Deps) {}

  execute(input: { year?: number; status?: FiscalYearStatus; search?: string; page: PageRequest }) {
    return this.deps.directory.listFiscalYears(
      { year: input.year, status: input.status, search: input.search },
      input.page,
    );
  }
}

/** DSF follow-up: the fiscal years of one calendar year with the banner counters. */
export class AdminListDsfTracking {
  constructor(private readonly deps: Deps) {}

  async execute(input: { year?: number; status?: FiscalYearStatus; search?: string; page: PageRequest }) {
    const [page, banner] = await Promise.all([
      this.deps.directory.listFiscalYears({ year: input.year, status: input.status, search: input.search }, input.page),
      this.deps.directory.dsfBanner(input.year),
    ]);
    return { ...page, banner, year: input.year ?? null };
  }
}

export class AdminListOperations {
  constructor(private readonly deps: Deps) {}

  async execute(input: { filter: OperationFilter; page: PageRequest }) {
    const { from, to } = input.filter;
    if (from !== undefined && to !== undefined && from > to) {
      throw validationError("INVALID_PERIOD", "La date de début doit précéder la date de fin", { field: "from" });
    }
    const page = await this.deps.directory.listOperations(input.filter, input.page);
    return { ...page, items: page.items.map(withCategoryLabel) };
  }
}

const withCategoryLabel = (row: OperationRow) => ({ ...row, categoryLabel: categoryLabel(row.categoryCode) });

/**
 * One operation, read-only. Customer identity and the client mutation id are left out on purpose:
 * support does not need them, and they are other people's personal data.
 */
export class AdminGetOperationDetail {
  constructor(private readonly deps: Deps & { operations: OperationRepository }) {}

  async execute(input: { ownerId: string; businessId: string; operationId: string }) {
    const { directory, operations } = this.deps;
    const operation = await operations.find(input.ownerId, input.businessId, input.operationId);
    if (operation === null) throw notFoundError("OPERATION_NOT_FOUND", "Cette opération n'existe pas");
    const business = await directory.findBusiness(input.ownerId, input.businessId);
    return {
      businessName: business?.name ?? null,
      ownerId: input.ownerId,
      operation: describeOperation(operation),
    };
  }
}

function describeOperation(operation: Operation) {
  const common = {
    id: operation.id,
    businessId: operation.businessId,
    fiscalYearId: operation.fiscalYearId,
    type: operation.type,
    date: operation.date,
    amount: operation.amount,
    paymentMethod: operation.paymentMethod,
    categoryCode: operation.categoryCode,
    categoryLabel: categoryLabel(operation.categoryCode),
    status: operation.status,
    cancelledAt: operation.cancelledAt,
    cancelReason: operation.cancelReason,
    version: operation.version,
    createdAt: operation.createdAt,
    modifiedAt: operation.modifiedAt,
    // File names and storage paths stay private: only what is needed to see that a proof exists.
    receipts: operation.receipts.map(({ id, contentType, sizeBytes, addedAt }) => ({
      id,
      contentType,
      sizeBytes,
      addedAt,
    })),
  };
  switch (operation.type) {
    case "SALE":
      return {
        ...common,
        product: operation.product,
        quantity: operation.quantity,
        unitPrice: operation.unitPrice,
        amountReceived: operation.amountReceived,
        onlinePaid: operation.onlinePaid ?? 0,
        paymentReference: operation.paymentReference ?? null,
      };
    case "PURCHASE":
      return { ...common, supplier: operation.supplier, description: operation.description };
    case "EXPENSE":
      return { ...common, label: operation.label };
  }
}

export class AdminListAlerts {
  constructor(private readonly deps: Deps) {}

  execute(input: { severity?: AlertSeverity; includeResolved?: boolean; page: PageRequest }) {
    return this.deps.directory.listAlerts(
      { severity: input.severity, includeResolved: input.includeResolved ?? false },
      input.page,
    );
  }
}

export class AdminListPayments {
  constructor(private readonly deps: Deps) {}

  async execute(input: { status?: PaymentStatus; page: PageRequest }) {
    const page = await this.deps.directory.listPayments({ status: input.status }, input.page);
    return { ...page, items: page.items.map((row: PaymentRow) => ({ ...row, payerPhone: maskPhone(row.payerPhone) })) };
  }
}

export class AdminListAdmins {
  constructor(private readonly deps: Deps) {}

  async execute() {
    return { items: await this.deps.directory.listAdmins() };
  }
}

export class AdminGetOverview {
  constructor(private readonly deps: Deps) {}

  async execute() {
    const now = this.deps.clock.now();
    return { generatedAt: now, ...(await this.deps.directory.overview(now)) };
  }
}

export class AdminSearchPlatform {
  constructor(private readonly deps: Deps) {}

  async execute(input: { text: string }) {
    const text = input.text.trim();
    if (text.length < 2) {
      throw validationError("SEARCH_TOO_SHORT", "Saisissez au moins 2 caractères", { field: "q" });
    }
    const now = this.deps.clock.now();
    const result = await this.deps.directory.search(text, 5, now);
    return {
      users: result.users.map(({ lockedUntil, suspendedAt, ...row }) => ({
        ...row,
        status: statusOf({ lockedUntil, suspendedAt }, now),
      })),
      businesses: result.businesses,
    };
  }
}

export type { FiscalYearRow };
