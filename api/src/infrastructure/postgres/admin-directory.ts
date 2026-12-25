import { Pool, QueryResultRow } from "pg";
import {
  AdminDirectory,
  AdminRow,
  AlertRow,
  BusinessRow,
  DsfBanner,
  FiscalYearRow,
  OperationFilter,
  OperationRow,
  Overview,
  Page,
  PageRequest,
  PaymentRow,
  SearchResult,
  UserFilter,
  UserRow,
} from "../../application/ports/admin-directory";
import { FISCAL_YEAR_STATUSES, FiscalYearStatus } from "../../domain/business/fiscal-year";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Builds a WHERE clause with bind parameters only: no value is ever written into the SQL text. */
class Where {
  private readonly params: unknown[] = [];
  private readonly clauses: string[] = [];

  /** Every `?` in `sql` stands for the same value (one bind parameter). */
  add(sql: string, value: unknown): this {
    this.params.push(value);
    this.clauses.push(sql.replaceAll("?", `$${this.params.length}`));
    return this;
  }

  raw(sql: string): this {
    this.clauses.push(sql);
    return this;
  }

  get values(): unknown[] {
    return [...this.params];
  }

  get sql(): string {
    return this.clauses.length === 0 ? "" : `where ${this.clauses.join(" and ")}`;
  }
}

const n = (value: unknown): number => Number(value);
const nullable = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
/** Text search without LIKE wildcards: `strpos` treats `%` and `_` as ordinary characters. */
const contains = (column: string, placeholder: string) =>
  `strpos(lower(coalesce(${column}, '')), lower(${placeholder})) > 0`;
const compact = (text: string) => text.replace(/\s+/g, "");

export class PostgresAdminDirectory implements AdminDirectory {
  constructor(private readonly pool: Pool) {}

  /** Runs the page query and the count query side by side. */
  private async paged<R extends QueryResultRow, T>(
    where: Where,
    page: PageRequest,
    select: (whereSql: string, limitParam: number, offsetParam: number) => string,
    countFrom: string,
    map: (row: R) => T,
  ): Promise<Page<T>> {
    const base = where.values;
    const [data, count] = await Promise.all([
      this.pool.query<R>(select(where.sql, base.length + 1, base.length + 2), [...base, page.limit, page.offset]),
      this.pool.query<{ total: string }>(`select count(*) as total ${countFrom} ${where.sql}`, base),
    ]);
    return { items: data.rows.map(map), total: n(count.rows[0].total), limit: page.limit, offset: page.offset };
  }

  // ------------------------------------------------------------------ users

  private userWhere(filter: UserFilter): Where {
    const where = new Where();
    if (filter.search) where.add(contains("u.data->>'phone'", "?"), compact(filter.search));
    // Suspension outranks the temporary lock: a suspended account is never counted as locked or active.
    if (filter.status === "SUSPENDED") where.raw("c.suspended_at is not null");
    if (filter.status === "LOCKED") {
      where.raw("c.suspended_at is null").add("(c.attempts->>'lockedUntil')::bigint > ?", filter.now);
    }
    if (filter.status === "ACTIVE") {
      where.raw("c.suspended_at is null").add("coalesce((c.attempts->>'lockedUntil')::bigint, 0) <= ?", filter.now);
    }
    if (filter.signedUpLast7Days) where.add("(u.data->>'createdAt')::bigint >= ?", filter.now - 7 * DAY_MS);
    return where;
  }

  listUsers(filter: UserFilter, page: PageRequest): Promise<Page<UserRow>> {
    const order = filter.sort === "businesses" ? "business_count desc, created_at desc" : "created_at desc";
    type Row = {
      id: string;
      phone: string;
      created_at: string;
      business_count: number;
      locked_until: string | null;
      suspended_at: string | null;
    };
    const from = "from public.users u left join public.credentials c on c.user_id = u.id";
    return this.paged<Row, UserRow>(
      this.userWhere(filter),
      page,
      (whereSql, limit, offset) => `
        select u.id, u.data->>'phone' as phone, (u.data->>'createdAt')::bigint as created_at,
               (select count(*)::int from public.businesses b where b.owner_id = u.id) as business_count,
               (c.attempts->>'lockedUntil')::bigint as locked_until,
               (extract(epoch from c.suspended_at) * 1000)::bigint as suspended_at
          ${from} ${whereSql}
         order by ${order}, u.id
         limit $${limit} offset $${offset}`,
      from,
      (row) => ({
        id: row.id,
        phone: row.phone,
        createdAt: n(row.created_at),
        businessCount: row.business_count,
        lockedUntil: nullable(row.locked_until),
        suspendedAt: nullable(row.suspended_at),
      }),
    );
  }

  async countUsersByStatus(now: number) {
    const { rows } = await this.pool.query<{ all: number; locked: number; suspended: number }>(
      `select count(*)::int as "all",
              (count(*) filter (where c.suspended_at is null and (c.attempts->>'lockedUntil')::bigint > $1))::int as locked,
              (count(*) filter (where c.suspended_at is not null))::int as suspended
         from public.users u left join public.credentials c on c.user_id = u.id`,
      [now],
    );
    const { all, locked, suspended } = rows[0];
    return { all, locked, suspended, active: all - locked - suspended };
  }

  async findUser(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null; // not a UUID: nothing to look for (and no cast error)
    const { rows } = await this.pool.query<{
      id: string;
      phone: string;
      created_at: string;
      active_business_id: string | null;
      business_count: number;
      locked_until: string | null;
      failed_attempts: number | null;
      suspended_at: string | null;
      suspend_reason: string | null;
      suspended_by_email: string | null;
    }>(
      `select u.id, u.data->>'phone' as phone, (u.data->>'createdAt')::bigint as created_at,
              u.data->>'activeBusinessId' as active_business_id,
              (select count(*)::int from public.businesses b where b.owner_id = u.id) as business_count,
              (c.attempts->>'lockedUntil')::bigint as locked_until,
              (c.attempts->>'failedAttempts')::int as failed_attempts,
              (extract(epoch from c.suspended_at) * 1000)::bigint as suspended_at,
              c.suspend_reason,
              (select a.email from public.admins a where a.id = c.suspended_by) as suspended_by_email
         from public.users u left join public.credentials c on c.user_id = u.id
        where u.id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      phone: row.phone,
      createdAt: n(row.created_at),
      businessCount: row.business_count,
      lockedUntil: nullable(row.locked_until),
      suspendedAt: nullable(row.suspended_at),
      activeBusinessId: row.active_business_id,
      failedAttempts: row.failed_attempts ?? 0,
      suspension:
        row.suspended_at === null
          ? null
          : { at: n(row.suspended_at), byEmail: row.suspended_by_email, reason: row.suspend_reason ?? "" },
    };
  }

  // ------------------------------------------------------------- businesses

  private static readonly BUSINESS_COLUMNS = `
    b.owner_id, b.id, b.data->>'name' as name, b.data->>'activityType' as activity_type,
    b.data->>'taxpayerNumber' as taxpayer_number, b.data->>'regime' as regime,
    u.data->>'phone' as owner_phone, (b.data->>'createdAt')::bigint as created_at`;

  private static readonly BUSINESS_COUNTS = `
    (select count(*)::int from public.fiscal_years f where f.owner_id = p.owner_id and f.business_id = p.id) as fiscal_year_count,
    (select count(*)::int from public.operations o where o.owner_id = p.owner_id and o.business_id = p.id) as operation_count`;

  private static toBusiness(row: BusinessDbRow): BusinessRow {
    return {
      ownerId: row.owner_id,
      id: row.id,
      name: row.name,
      activityType: row.activity_type,
      taxpayerNumber: row.taxpayer_number,
      regime: row.regime,
      ownerPhone: row.owner_phone,
      createdAt: n(row.created_at),
      fiscalYearCount: row.fiscal_year_count,
      operationCount: row.operation_count,
    };
  }

  private businessWhere(filter: { search?: string; regime?: string; ownerId?: string }): Where {
    const where = new Where();
    if (filter.ownerId) where.add("b.owner_id = ?::uuid", filter.ownerId);
    if (filter.regime) where.add("b.data->>'regime' = ?", filter.regime);
    if (filter.search) {
      where.add(
        `(${contains("b.data->>'name'", "?")}
          or ${contains("b.data->>'taxpayerNumber'", "?")}
          or ${contains("u.data->>'phone'", "?")})`.trim(),
        filter.search,
      );
    }
    return where;
  }

  listBusinesses(
    filter: { search?: string; regime?: string; ownerId?: string },
    page: PageRequest,
  ): Promise<Page<BusinessRow>> {
    const where = this.businessWhere(filter);
    const from = "from public.businesses b join public.users u on u.id = b.owner_id";
    return this.paged<BusinessDbRow, BusinessRow>(
      where,
      page,
      (whereSql, limit, offset) => `
        with p as (
          select ${PostgresAdminDirectory.BUSINESS_COLUMNS}
            ${from} ${whereSql}
           order by (b.data->>'createdAt')::bigint desc, b.owner_id, b.id
           limit $${limit} offset $${offset})
        select p.*, ${PostgresAdminDirectory.BUSINESS_COUNTS} from p
         order by p.created_at desc, p.owner_id, p.id`,
      from,
      PostgresAdminDirectory.toBusiness,
    );
  }

  async findBusiness(ownerId: string, businessId: string): Promise<BusinessRow | null> {
    if (!/^[0-9a-f-]{36}$/i.test(ownerId)) return null;
    const { rows } = await this.pool.query<BusinessDbRow>(
      `with p as (
         select ${PostgresAdminDirectory.BUSINESS_COLUMNS}
           from public.businesses b join public.users u on u.id = b.owner_id
          where b.owner_id = $1 and b.id = $2)
       select p.*, ${PostgresAdminDirectory.BUSINESS_COUNTS} from p`,
      [ownerId, businessId],
    );
    return rows[0] ? PostgresAdminDirectory.toBusiness(rows[0]) : null;
  }

  // ----------------------------------------------------------- fiscal years

  private static readonly BLOCKING_ALERT = `
    exists (select 1 from public.alerts a
             where a.owner_id = f.owner_id and a.fiscal_year_id = f.id
               and a.data->>'severity' = 'BLOCKING' and a.data->>'resolved' = 'false')`;

  listFiscalYears(
    filter: { year?: number; status?: FiscalYearStatus; search?: string; ownerId?: string; businessId?: string },
    page: PageRequest,
  ): Promise<Page<FiscalYearRow>> {
    const where = new Where();
    if (filter.ownerId) where.add("f.owner_id = ?::uuid", filter.ownerId);
    if (filter.businessId) where.add("f.business_id = ?", filter.businessId);
    if (filter.year !== undefined) where.add("substr(f.data->>'startDate', 1, 4) = ?", String(filter.year));
    if (filter.status) where.add("f.data->>'status' = ?", filter.status);
    if (filter.search) {
      where.add(
        `(${contains("b.data->>'name'", "?")} or ${contains("b.data->>'taxpayerNumber'", "?")})`,
        filter.search,
      );
    }
    const from = `from public.fiscal_years f
      join public.businesses b on b.owner_id = f.owner_id and b.id = f.business_id`;
    type Row = {
      owner_id: string;
      business_id: string;
      business_name: string;
      taxpayer_number: string | null;
      id: string;
      start_date: string;
      end_date: string;
      status: FiscalYearStatus;
      closed_at: string | null;
      operation_count: number;
      open_blocking: number;
      dsf_generated_at: string | null;
    };
    return this.paged<Row, FiscalYearRow>(
      where,
      page,
      (whereSql, limit, offset) => `
        select f.owner_id, f.business_id, b.data->>'name' as business_name,
               b.data->>'taxpayerNumber' as taxpayer_number, f.id,
               f.data->>'startDate' as start_date, f.data->>'endDate' as end_date, f.data->>'status' as status,
               (f.data->>'closedAt')::bigint as closed_at,
               (select count(*)::int from public.operations o
                 where o.owner_id = f.owner_id and o.fiscal_year_id = f.id) as operation_count,
               (select count(*)::int from public.alerts a
                 where a.owner_id = f.owner_id and a.fiscal_year_id = f.id
                   and a.data->>'severity' = 'BLOCKING' and a.data->>'resolved' = 'false') as open_blocking,
               (select (d.data->>'generatedAt')::bigint from public.dsf_statements d
                 where d.owner_id = f.owner_id and d.fiscal_year_id = f.id) as dsf_generated_at
          ${from} ${whereSql}
         order by f.data->>'startDate' desc, f.owner_id, f.id
         limit $${limit} offset $${offset}`,
      from,
      (row) => ({
        ownerId: row.owner_id,
        businessId: row.business_id,
        businessName: row.business_name,
        taxpayerNumber: row.taxpayer_number,
        id: row.id,
        startDate: row.start_date,
        endDate: row.end_date,
        status: row.status,
        closedAt: nullable(row.closed_at),
        operationCount: row.operation_count,
        openBlockingAlerts: row.open_blocking,
        dsfGeneratedAt: nullable(row.dsf_generated_at),
      }),
    );
  }

  async dsfBanner(year: number | undefined): Promise<DsfBanner> {
    const { rows } = await this.pool.query<{ generated: number; ready: number; blocked: number }>(
      `select (count(*) filter (where f.data->>'status' in ('GENERATED', 'EXPORTED', 'CLOSED')))::int as generated,
              (count(*) filter (where f.data->>'status' in ('READY', 'EXPORTED')))::int as ready,
              (count(*) filter (where f.data->>'status' <> 'CLOSED' and ${PostgresAdminDirectory.BLOCKING_ALERT}))::int as blocked
         from public.fiscal_years f
        where ($1::text is null or substr(f.data->>'startDate', 1, 4) = $1::text)`,
      [year === undefined ? null : String(year)],
    );
    return {
      generatedCount: rows[0].generated,
      readyOrExportedCount: rows[0].ready,
      blockedCount: rows[0].blocked,
    };
  }

  // ------------------------------------------------------------- operations

  listOperations(filter: OperationFilter, page: PageRequest): Promise<Page<OperationRow>> {
    const where = new Where();
    if (filter.ownerId) where.add("o.owner_id = ?::uuid", filter.ownerId);
    if (filter.businessId) where.add("o.business_id = ?", filter.businessId);
    if (filter.fiscalYearId) where.add("o.fiscal_year_id = ?", filter.fiscalYearId);
    if (filter.type) where.add("o.data->>'type' = ?", filter.type);
    if (filter.paymentMethod) where.add("o.data->>'paymentMethod' = ?", filter.paymentMethod);
    if (filter.status) where.add("o.data->>'status' = ?", filter.status);
    if (filter.receipt === "with") where.raw("jsonb_array_length(o.data->'receipts') > 0");
    if (filter.receipt === "without") where.raw("jsonb_array_length(o.data->'receipts') = 0");
    if (filter.from) where.add("o.data->>'date' >= ?", filter.from);
    if (filter.to) where.add("o.data->>'date' <= ?", filter.to);
    const from = `from public.operations o
      join public.businesses b on b.owner_id = o.owner_id and b.id = o.business_id`;
    type Row = {
      owner_id: string;
      business_id: string;
      business_name: string;
      id: string;
      fiscal_year_id: string;
      date: string;
      type: OperationRow["type"];
      amount: string;
      category_code: string | null;
      payment_method: string;
      status: OperationRow["status"];
      receipt_count: number;
      version: number;
      created_at: string;
      modified_at: string;
    };
    return this.paged<Row, OperationRow>(
      where,
      page,
      (whereSql, limit, offset) => `
        select o.owner_id, o.business_id, b.data->>'name' as business_name, o.id, o.fiscal_year_id,
               o.data->>'date' as date, o.data->>'type' as type, (o.data->>'amount')::bigint as amount,
               o.data->>'categoryCode' as category_code, o.data->>'paymentMethod' as payment_method,
               o.data->>'status' as status, jsonb_array_length(o.data->'receipts') as receipt_count,
               (o.data->>'version')::int as version,
               (o.data->>'createdAt')::bigint as created_at, (o.data->>'modifiedAt')::bigint as modified_at
          ${from} ${whereSql}
         order by o.data->>'date' desc, (o.data->>'modifiedAt')::bigint desc, o.id
         limit $${limit} offset $${offset}`,
      from,
      (row) => ({
        ownerId: row.owner_id,
        businessId: row.business_id,
        businessName: row.business_name,
        id: row.id,
        fiscalYearId: row.fiscal_year_id,
        date: row.date,
        type: row.type,
        amount: n(row.amount),
        categoryCode: row.category_code,
        paymentMethod: row.payment_method,
        status: row.status,
        receiptCount: row.receipt_count,
        version: row.version,
        createdAt: n(row.created_at),
        modifiedAt: n(row.modified_at),
      }),
    );
  }

  // ----------------------------------------------------------------- alerts

  private static readonly ALERT_SELECT = `
    select a.owner_id, a.business_id, b.data->>'name' as business_name, a.fiscal_year_id, a.id,
           a.data->>'code' as code, a.data->>'severity' as severity, a.data->>'message' as message,
           a.data->>'operationId' as operation_id, (a.data->>'resolved')::boolean as resolved,
           (a.data->>'createdAt')::bigint as created_at
      from public.alerts a
      join public.businesses b on b.owner_id = a.owner_id and b.id = a.business_id`;

  private static toAlert(row: AlertDbRow): AlertRow {
    return {
      ownerId: row.owner_id,
      businessId: row.business_id,
      businessName: row.business_name,
      fiscalYearId: row.fiscal_year_id,
      id: row.id,
      code: row.code,
      severity: row.severity,
      message: row.message,
      operationId: row.operation_id,
      resolved: row.resolved,
      createdAt: n(row.created_at),
    };
  }

  listAlerts(
    filter: { severity?: AlertRow["severity"]; includeResolved: boolean; ownerId?: string; businessId?: string },
    page: PageRequest,
  ): Promise<Page<AlertRow>> {
    const where = new Where();
    if (!filter.includeResolved) where.raw("a.data->>'resolved' = 'false'");
    if (filter.severity) where.add("a.data->>'severity' = ?", filter.severity);
    if (filter.ownerId) where.add("a.owner_id = ?::uuid", filter.ownerId);
    if (filter.businessId) where.add("a.business_id = ?", filter.businessId);
    const from = `from public.alerts a join public.businesses b on b.owner_id = a.owner_id and b.id = a.business_id`;
    return this.paged<AlertDbRow, AlertRow>(
      where,
      page,
      (whereSql, limit, offset) => `
        ${PostgresAdminDirectory.ALERT_SELECT} ${whereSql}
         order by (a.data->>'severity' = 'BLOCKING') desc, (a.data->>'createdAt')::bigint desc, a.id
         limit $${limit} offset $${offset}`,
      from,
      PostgresAdminDirectory.toAlert,
    );
  }

  async openAlertsOf(ownerId: string, businessId: string): Promise<AlertRow[]> {
    const { rows } = await this.pool.query<AlertDbRow>(
      `${PostgresAdminDirectory.ALERT_SELECT}
        where a.owner_id = $1::uuid and a.business_id = $2 and a.data->>'resolved' = 'false'
        order by (a.data->>'severity' = 'BLOCKING') desc, (a.data->>'createdAt')::bigint desc, a.id
        limit 200`,
      [ownerId, businessId],
    );
    return rows.map(PostgresAdminDirectory.toAlert);
  }

  // --------------------------------------------------------------- payments

  listPayments(
    filter: { status?: PaymentRow["status"]; ownerId?: string; businessId?: string },
    page: PageRequest,
  ): Promise<Page<PaymentRow>> {
    const where = new Where();
    if (filter.status) where.add("p.status = ?", filter.status);
    if (filter.ownerId) where.add("p.owner_id = ?::uuid", filter.ownerId);
    if (filter.businessId) where.add("p.business_id = ?", filter.businessId);
    const from = "from public.payment_requests p";
    type Row = {
      owner_id: string;
      business_id: string;
      operation_id: string;
      id: string;
      payer_phone: string;
      amount: string;
      operator: PaymentRow["operator"];
      status: PaymentRow["status"];
      reason: string | null;
      created_at: string;
    };
    return this.paged<Row, PaymentRow>(
      where,
      page,
      (whereSql, limit, offset) => `
        select p.owner_id, p.business_id, p.operation_id, p.id, p.data->>'payerPhone' as payer_phone,
               (p.data->>'amount')::bigint as amount, p.data->>'operator' as operator, p.status,
               p.data->>'reason' as reason, (p.data->>'createdAt')::bigint as created_at
          ${from} ${whereSql}
         order by (p.data->>'createdAt')::bigint desc, p.id
         limit $${limit} offset $${offset}`,
      from,
      (row) => ({
        ownerId: row.owner_id,
        businessId: row.business_id,
        operationId: row.operation_id,
        id: row.id,
        payerPhone: row.payer_phone,
        amount: n(row.amount),
        operator: row.operator,
        status: row.status,
        reason: row.reason,
        createdAt: n(row.created_at),
      }),
    );
  }

  // ------------------------------------------------------------------ admins

  async listAdmins(): Promise<AdminRow[]> {
    const { rows } = await this.pool.query<{
      id: string;
      email: string;
      display_name: string;
      role: AdminRow["role"];
      status: AdminRow["status"];
      totp_confirmed: boolean;
      created_at: Date;
    }>(
      `select id, email, display_name, role, status, totp_confirmed, created_at
         from public.admins order by created_at, id limit 200`,
    );
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      status: row.status,
      totpConfirmed: row.totp_confirmed,
      createdAt: row.created_at.getTime(),
    }));
  }

  // --------------------------------------------------------------- overview

  async overview(now: number): Promise<Overview> {
    const [counts, years, payments] = await Promise.all([
      this.pool.query<Record<string, number>>(
        `select
           (select count(*)::int from public.users) as users_total,
           (select count(*)::int from public.users where (data->>'createdAt')::bigint >= $1) as users_7,
           (select count(*)::int from public.users where (data->>'createdAt')::bigint >= $2) as users_30,
           (select count(*)::int from public.credentials
             where suspended_at is null and (attempts->>'lockedUntil')::bigint > $3) as users_locked,
           (select count(*)::int from public.credentials where suspended_at is not null) as users_suspended,
           (select count(*)::int from public.businesses) as businesses,
           (select count(*)::int from public.operations) as operations,
           (select count(*)::int from public.operations where (data->>'createdAt')::bigint >= $1) as operations_7,
           (select count(*)::int from public.operations where data->>'status' = 'CANCELLED') as operations_cancelled,
           (select count(*)::int from public.alerts
             where data->>'resolved' = 'false' and data->>'severity' = 'BLOCKING') as alerts_blocking,
           (select count(*)::int from public.alerts
             where data->>'resolved' = 'false' and data->>'severity' = 'WARNING') as alerts_warning`,
        [now - 7 * DAY_MS, now - 30 * DAY_MS, now],
      ),
      this.pool.query<{ status: FiscalYearStatus; total: number }>(
        `select data->>'status' as status, count(*)::int as total from public.fiscal_years group by 1`,
      ),
      this.pool.query<{ pending: number; successful: number; failed: number; amount: string }>(
        `select (count(*) filter (where status = 'PENDING'))::int as pending,
                (count(*) filter (where status = 'SUCCESSFUL'))::int as successful,
                (count(*) filter (where status = 'FAILED'))::int as failed,
                coalesce(sum((data->>'amount')::bigint) filter (where status = 'SUCCESSFUL'), 0) as amount
           from public.payment_requests`,
      ),
    ]);
    const c = counts.rows[0];
    const byStatus = Object.fromEntries(FISCAL_YEAR_STATUSES.map((status) => [status, 0])) as Record<
      FiscalYearStatus,
      number
    >;
    for (const row of years.rows) if (row.status in byStatus) byStatus[row.status] = row.total;
    const p = payments.rows[0];
    return {
      users: {
        total: c.users_total,
        newLast7Days: c.users_7,
        newLast30Days: c.users_30,
        locked: c.users_locked,
        suspended: c.users_suspended,
      },
      businesses: { total: c.businesses },
      fiscalYears: byStatus,
      operations: { total: c.operations, createdLast7Days: c.operations_7, cancelled: c.operations_cancelled },
      alerts: { openBlocking: c.alerts_blocking, openWarning: c.alerts_warning },
      payments: { pending: p.pending, successful: p.successful, failed: p.failed, successfulAmount: n(p.amount) },
    };
  }

  // ----------------------------------------------------------------- search

  async search(text: string, limitPerKind: number, now: number): Promise<SearchResult> {
    const page = { limit: limitPerKind, offset: 0 };
    const [users, businesses] = await Promise.all([
      this.listUsers({ search: text, sort: "createdAt", now }, page),
      this.listBusinesses({ search: text }, page),
    ]);
    return { users: users.items, businesses: businesses.items };
  }
}

interface BusinessDbRow {
  owner_id: string;
  id: string;
  name: string;
  activity_type: string;
  taxpayer_number: string | null;
  regime: string | null;
  owner_phone: string;
  created_at: string;
  fiscal_year_count: number;
  operation_count: number;
}

interface AlertDbRow {
  owner_id: string;
  business_id: string;
  business_name: string;
  fiscal_year_id: string;
  id: string;
  code: string;
  severity: AlertRow["severity"];
  message: string;
  operation_id: string | null;
  resolved: boolean;
  created_at: string;
}
