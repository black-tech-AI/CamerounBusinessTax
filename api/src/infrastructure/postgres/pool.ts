import { Pool as PgPool, QueryResultRow } from "pg";
import { RestSqlPool } from "./rest-sql-pool";

export interface SqlQueryResult<T = QueryResultRow> {
  rows: T[];
  rowCount: number | null;
}

export interface SqlClient {
  query<T = QueryResultRow>(text: string, values?: unknown[]): Promise<SqlQueryResult<T>>;
  release(): void;
}

export interface SqlPool {
  query<T = QueryResultRow>(text: string, values?: unknown[]): Promise<SqlQueryResult<T>>;
  connect(): Promise<SqlClient>;
  end(): Promise<void>;
}

export interface PoolOptions {
  databaseUrl: string;
  supabaseUrl: string;
  serviceRoleKey: string;
  /** `rest` uses the Supabase HTTPS Data API; `pg` uses the native PostgreSQL pool. */
  driver?: "rest" | "pg";
}

/**
 * One pool for the whole process. `rest` is the default because Supabase's HTTPS Data API is
 * reachable even when the PostgreSQL hostname resolves only over IPv6 or the old pooler DNS is
 * unavailable; `pg` remains available when a real pooler connection string is configured.
 */
export function createPool(options: PoolOptions): SqlPool {
  if (options.driver === "pg") {
    const pool = new PgPool({
      connectionString: options.databaseUrl,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: { rejectUnauthorized: false },
    });
    return {
      query: <T = QueryResultRow>(text: string, values?: unknown[]) =>
        pool.query(text, values as never[]) as unknown as Promise<SqlQueryResult<T>>,
      connect: async () => (await pool.connect()) as unknown as SqlClient,
      end: () => pool.end(),
    };
  }
  return new RestSqlPool(options.supabaseUrl, options.serviceRoleKey);
}

/** Runs `work` sequentially. PostgREST has no cross-request transactions, so `pg` is needed for
 *  strict transactional rollback; with `rest`, the repositories issue idempotent upserts. */
export async function inTransaction<T>(pool: SqlPool, work: (client: SqlClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    return await work(client);
  } finally {
    client.release();
  }
}
