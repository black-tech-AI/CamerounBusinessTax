import { AdminRole, AdminStatus } from "../../domain/admin/admin";
import { AlertSeverity } from "../../domain/checks/alert";
import { FiscalYearStatus } from "../../domain/business/fiscal-year";
import { PaymentOperator, PaymentStatus } from "../../domain/payments/payment-request";

/**
 * Read-only views of the platform for the back-office (DECISIONS D54).
 *
 * Nothing here writes: the portal consults entrepreneurs' data, it never changes it. Every method
 * receives only already-validated, bounded inputs; the adapter must still use bind parameters.
 */

export interface PageRequest {
  readonly limit: number;
  readonly offset: number;
}

export interface Page<T> {
  readonly items: T[];
  /** Number of rows matching the filters, whatever the page. */
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export interface UserRow {
  readonly id: string;
  readonly phone: string;
  readonly createdAt: number;
  readonly businessCount: number;
  /** End of the current anti-brute-force lock (ms), or null when the account is not locked. */
  readonly lockedUntil: number | null;
  /** When an administrator suspended the account, or null. */
  readonly suspendedAt: number | null;
}

export interface BusinessRow {
  readonly ownerId: string;
  readonly id: string;
  readonly name: string;
  readonly activityType: string;
  readonly taxpayerNumber: string | null;
  readonly regime: string | null;
  readonly ownerPhone: string;
  readonly createdAt: number;
  readonly fiscalYearCount: number;
  readonly operationCount: number;
}

export interface FiscalYearRow {
  readonly ownerId: string;
  readonly businessId: string;
  readonly businessName: string;
  readonly taxpayerNumber: string | null;
  readonly id: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly status: FiscalYearStatus;
  readonly closedAt: number | null;
  readonly operationCount: number;
  readonly openBlockingAlerts: number;
  /** When the DSF of this year was last generated, or null when none exists. */
  readonly dsfGeneratedAt: number | null;
}

export interface DsfBanner {
  /** Years whose DSF was produced: GENERATED, EXPORTED or CLOSED. */
  readonly generatedCount: number;
  readonly readyOrExportedCount: number;
  /** Years not closed that carry at least one open blocking alert. */
  readonly blockedCount: number;
}

export interface OperationRow {
  readonly ownerId: string;
  readonly businessId: string;
  readonly businessName: string;
  readonly id: string;
  readonly fiscalYearId: string;
  readonly date: string;
  readonly type: "SALE" | "PURCHASE" | "EXPENSE";
  readonly amount: number;
  readonly categoryCode: string | null;
  readonly paymentMethod: string;
  readonly status: "ACTIVE" | "CANCELLED";
  readonly receiptCount: number;
  readonly version: number;
  readonly createdAt: number;
  readonly modifiedAt: number;
}

export interface AlertRow {
  readonly ownerId: string;
  readonly businessId: string;
  readonly businessName: string;
  readonly fiscalYearId: string;
  readonly id: string;
  readonly code: string;
  readonly severity: AlertSeverity;
  readonly message: string;
  readonly operationId: string | null;
  readonly resolved: boolean;
  readonly createdAt: number;
}

export interface PaymentRow {
  readonly ownerId: string;
  readonly businessId: string;
  readonly operationId: string;
  readonly id: string;
  readonly payerPhone: string;
  readonly amount: number;
  readonly operator: PaymentOperator | null;
  readonly status: PaymentStatus;
  readonly reason: string | null;
  readonly createdAt: number;
}

export interface AdminRow {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: AdminRole;
  readonly status: AdminStatus;
  readonly totpConfirmed: boolean;
  readonly createdAt: number;
}

export interface Overview {
  readonly users: { total: number; newLast7Days: number; newLast30Days: number; locked: number; suspended: number };
  readonly businesses: { total: number };
  readonly fiscalYears: Record<FiscalYearStatus, number>;
  readonly operations: { total: number; createdLast7Days: number; cancelled: number };
  readonly alerts: { openBlocking: number; openWarning: number };
  readonly payments: { pending: number; successful: number; failed: number; successfulAmount: number };
}

export interface SearchResult {
  readonly users: UserRow[];
  readonly businesses: BusinessRow[];
}

export interface UserFilter {
  readonly search?: string;
  readonly status?: "ACTIVE" | "LOCKED" | "SUSPENDED";
  /** Only accounts created in the last seven days. */
  readonly signedUpLast7Days?: boolean;
  readonly sort: "createdAt" | "businesses";
  /** Current time (ms): decides who is locked. */
  readonly now: number;
}

export interface OperationFilter {
  readonly ownerId?: string;
  readonly businessId?: string;
  readonly fiscalYearId?: string;
  readonly type?: "SALE" | "PURCHASE" | "EXPENSE";
  readonly paymentMethod?: string;
  readonly status?: "ACTIVE" | "CANCELLED";
  readonly receipt?: "with" | "without";
  /** Inclusive bounds, `YYYY-MM-DD`. */
  readonly from?: string;
  readonly to?: string;
}

export interface AdminDirectory {
  listUsers(filter: UserFilter, page: PageRequest): Promise<Page<UserRow>>;
  countUsersByStatus(now: number): Promise<{ all: number; active: number; locked: number; suspended: number }>;
  findUser(id: string): Promise<
    | (UserRow & {
        activeBusinessId: string | null;
        failedAttempts: number;
        suspension: { at: number; byEmail: string | null; reason: string } | null;
      })
    | null
  >;

  listBusinesses(
    filter: { search?: string; regime?: string; ownerId?: string },
    page: PageRequest,
  ): Promise<Page<BusinessRow>>;
  findBusiness(ownerId: string, businessId: string): Promise<BusinessRow | null>;

  listFiscalYears(
    filter: { year?: number; status?: FiscalYearStatus; search?: string; ownerId?: string; businessId?: string },
    page: PageRequest,
  ): Promise<Page<FiscalYearRow>>;
  dsfBanner(year: number | undefined): Promise<DsfBanner>;

  listOperations(filter: OperationFilter, page: PageRequest): Promise<Page<OperationRow>>;

  listAlerts(
    filter: { severity?: AlertSeverity; includeResolved: boolean; ownerId?: string; businessId?: string },
    page: PageRequest,
  ): Promise<Page<AlertRow>>;
  /** Open alerts of one business, most serious first. */
  openAlertsOf(ownerId: string, businessId: string): Promise<AlertRow[]>;

  listPayments(
    filter: { status?: PaymentStatus; ownerId?: string; businessId?: string },
    page: PageRequest,
  ): Promise<Page<PaymentRow>>;

  listAdmins(): Promise<AdminRow[]>;
  overview(now: number): Promise<Overview>;
  search(text: string, limitPerKind: number, now: number): Promise<SearchResult>;
}
