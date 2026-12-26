import { ChangeCursor } from "../../domain/sync/change-cursor";
import type { SqlPool } from "./pool";
import { BusinessRepository, FiscalYearRepository } from "../../application/ports/business";
import {
  AlertRepository,
  CategoryRepository,
  CustomerRepository,
  DsfRepository,
  OperationRepository,
} from "../../application/ports/operations";
import { DsfStatement } from "../../domain/dsf/dsf-statement";
import { Alert } from "../../domain/checks/alert";
import { Business } from "../../domain/business/business";
import { FiscalYear } from "../../domain/business/fiscal-year";
import { CustomCategory } from "../../domain/operations/category";
import { Customer } from "../../domain/operations/customer";
import { Operation } from "../../domain/operations/operation";
import { inTransaction } from "./pool";

type Row<T> = { data: T };

export class PostgresBusinessRepository implements BusinessRepository {
  constructor(private readonly pool: SqlPool) {}

  async list(ownerId: string): Promise<Business[]> {
    const { rows } = await this.pool.query<Row<Business>>("select data from public.businesses where owner_id = $1", [
      ownerId,
    ]);
    return rows.map((row) => row.data);
  }

  async find(ownerId: string, businessId: string): Promise<Business | null> {
    const { rows } = await this.pool.query<Row<Business>>(
      "select data from public.businesses where owner_id = $1 and id = $2",
      [ownerId, businessId],
    );
    return rows[0]?.data ?? null;
  }

  async save(business: Business): Promise<void> {
    await this.pool.query(
      `insert into public.businesses (owner_id, id, data) values ($1, $2, $3)
       on conflict (owner_id, id) do update set data = excluded.data`,
      [business.ownerId, business.id, JSON.stringify(business)],
    );
  }
}

export class PostgresFiscalYearRepository implements FiscalYearRepository {
  constructor(private readonly pool: SqlPool) {}

  async list(ownerId: string, businessId: string): Promise<FiscalYear[]> {
    const { rows } = await this.pool.query<Row<FiscalYear>>(
      "select data from public.fiscal_years where owner_id = $1 and business_id = $2",
      [ownerId, businessId],
    );
    return rows.map((row) => row.data);
  }

  async find(ownerId: string, businessId: string, fiscalYearId: string): Promise<FiscalYear | null> {
    const { rows } = await this.pool.query<Row<FiscalYear>>(
      "select data from public.fiscal_years where owner_id = $1 and business_id = $2 and id = $3",
      [ownerId, businessId, fiscalYearId],
    );
    return rows[0]?.data ?? null;
  }

  async save(ownerId: string, fiscalYear: FiscalYear): Promise<void> {
    await this.pool.query(
      `insert into public.fiscal_years (owner_id, business_id, id, data) values ($1, $2, $3, $4)
       on conflict (owner_id, id) do update set data = excluded.data`,
      [ownerId, fiscalYear.businessId, fiscalYear.id, JSON.stringify(fiscalYear)],
    );
  }
}

export class PostgresOperationRepository implements OperationRepository {
  constructor(private readonly pool: SqlPool) {}

  async listByFiscalYear(ownerId: string, businessId: string, fiscalYearId: string): Promise<Operation[]> {
    const { rows } = await this.pool.query<Row<Operation>>(
      `select data from public.operations
        where owner_id = $1 and business_id = $2 and fiscal_year_id = $3`,
      [ownerId, businessId, fiscalYearId],
    );
    return rows.map((row) => row.data);
  }

  async find(ownerId: string, businessId: string, operationId: string): Promise<Operation | null> {
    const { rows } = await this.pool.query<Row<Operation>>(
      "select data from public.operations where owner_id = $1 and business_id = $2 and id = $3",
      [ownerId, businessId, operationId],
    );
    return rows[0]?.data ?? null;
  }

  async save(ownerId: string, operation: Operation): Promise<void> {
    await this.pool.query(
      `insert into public.operations (owner_id, business_id, id, fiscal_year_id, data) values ($1, $2, $3, $4, $5)
       on conflict (owner_id, business_id, id) do update set data = excluded.data`,
      [ownerId, operation.businessId, operation.id, operation.fiscalYearId, JSON.stringify(operation)],
    );
  }

  async listChangedSince(
    ownerId: string,
    businessId: string,
    after: ChangeCursor | null,
    limit: number,
  ): Promise<Operation[]> {
    const { rows } = await this.pool.query<Row<Operation>>(
      `select data from public.operations
        where owner_id = $1 and business_id = $2
          and ($3::bigint is null or ((data->>'modifiedAt')::bigint, id) > ($3::bigint, $4::text))
        order by (data->>'modifiedAt')::bigint, id
        limit $5`,
      [ownerId, businessId, after?.modifiedAt ?? null, after?.id ?? "", limit],
    );
    return rows.map((row) => row.data);
  }
}

export class PostgresCategoryRepository implements CategoryRepository {
  constructor(private readonly pool: SqlPool) {}

  async listCustom(ownerId: string, businessId: string): Promise<CustomCategory[]> {
    const { rows } = await this.pool.query<Row<CustomCategory>>(
      "select data from public.categories where owner_id = $1 and business_id = $2",
      [ownerId, businessId],
    );
    return rows.map((row) => row.data);
  }

  async find(ownerId: string, businessId: string, code: string): Promise<CustomCategory | null> {
    const { rows } = await this.pool.query<Row<CustomCategory>>(
      "select data from public.categories where owner_id = $1 and business_id = $2 and code = $3",
      [ownerId, businessId, code],
    );
    return rows[0]?.data ?? null;
  }

  async save(ownerId: string, category: CustomCategory): Promise<void> {
    await this.pool.query(
      `insert into public.categories (owner_id, business_id, code, data) values ($1, $2, $3, $4)
       on conflict (owner_id, business_id, code) do update set data = excluded.data`,
      [ownerId, category.businessId, category.code, JSON.stringify(category)],
    );
  }
}

export class PostgresCustomerRepository implements CustomerRepository {
  constructor(private readonly pool: SqlPool) {}

  async list(ownerId: string, businessId: string): Promise<Customer[]> {
    const { rows } = await this.pool.query<Row<Customer>>(
      "select data from public.customers where owner_id = $1 and business_id = $2",
      [ownerId, businessId],
    );
    return rows.map((row) => row.data);
  }

  async save(ownerId: string, customer: Customer): Promise<void> {
    await this.pool.query(
      `insert into public.customers (owner_id, business_id, id, data) values ($1, $2, $3, $4)
       on conflict (owner_id, business_id, id) do update set data = excluded.data`,
      [ownerId, customer.businessId, customer.id, JSON.stringify(customer)],
    );
  }
}

export class PostgresAlertRepository implements AlertRepository {
  constructor(private readonly pool: SqlPool) {}

  async list(ownerId: string, businessId: string, fiscalYearId: string): Promise<Alert[]> {
    const { rows } = await this.pool.query<Row<Alert>>(
      `select data from public.alerts where owner_id = $1 and business_id = $2 and fiscal_year_id = $3`,
      [ownerId, businessId, fiscalYearId],
    );
    return rows.map((row) => row.data);
  }

  async replaceAll(ownerId: string, businessId: string, fiscalYearId: string, alerts: readonly Alert[]): Promise<void> {
    await inTransaction(this.pool, async (client) => {
      await client.query("delete from public.alerts where owner_id = $1 and business_id = $2 and fiscal_year_id = $3", [
        ownerId,
        businessId,
        fiscalYearId,
      ]);
      for (const alert of alerts) {
        await client.query(
          `insert into public.alerts (owner_id, business_id, fiscal_year_id, id, data) values ($1, $2, $3, $4, $5)`,
          [ownerId, businessId, fiscalYearId, alert.id, JSON.stringify(alert)],
        );
      }
    });
  }
}

export class PostgresDsfRepository implements DsfRepository {
  constructor(private readonly pool: SqlPool) {}

  async find(ownerId: string, businessId: string, fiscalYearId: string): Promise<DsfStatement | null> {
    const { rows } = await this.pool.query<Row<DsfStatement>>(
      "select data from public.dsf_statements where owner_id = $1 and business_id = $2 and fiscal_year_id = $3",
      [ownerId, businessId, fiscalYearId],
    );
    return rows[0]?.data ?? null;
  }

  async save(ownerId: string, businessId: string, fiscalYearId: string, statement: DsfStatement): Promise<void> {
    await this.pool.query(
      `insert into public.dsf_statements (owner_id, business_id, fiscal_year_id, data) values ($1, $2, $3, $4)
       on conflict (owner_id, fiscal_year_id) do update set data = excluded.data, updated_at = now()`,
      [ownerId, businessId, fiscalYearId, JSON.stringify(statement)],
    );
  }
}
