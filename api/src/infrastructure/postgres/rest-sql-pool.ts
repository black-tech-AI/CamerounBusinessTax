import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { SqlClient, SqlPool, SqlQueryResult } from "./pool";

/**
 * PostgREST-backed implementation of the small SQL surface used by our repositories.
 *
 * Supabase's direct/pooler PostgreSQL hostnames are not always reachable (IPv6-only DNS or
 * deprecated `.pooler.supabase.io` host), while the HTTPS Data API on `SUPABASE_URL` works
 * everywhere. The repositories keep their SQL; this adapter translates those statements to
 * `@supabase/supabase-js` calls. `DATABASE_DRIVER=pg` restores the native `pg` pool.
 */
export class RestSqlPool implements SqlPool {
  private readonly client: SupabaseClient;

  constructor(supabaseUrl: string, serviceRoleKey: string) {
    this.client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async query<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<SqlQueryResult<T>> {
    const sql = text.replace(/\s+/g, " ").trim().replace(/;$/, "").replace(/\s+for\s+update$/i, "");

    // Cursor pagination in Postgres uses tuple comparison and JSONB casts that PostgREST cannot
    // express; apply the same ordering/filter in JS on the owner's operations.
    if (sql.includes("data->>'modifiedAt'")) return this.listChangedSince<T>(values);

    const select = /^select\s+(.+?)\s+from\s+([\w.]+)(?:\s+where\s+(.+?))?(?:\s+order\s+by\s+(.+?))?(?:\s+limit\s+\$(\d+))?$/i.exec(
      sql,
    );
    if (select) {
      const [, columns, table, where, , limitParam] = select;
      let query = this.client.from(tableName(table)).select(columns.trim());
      for (const condition of parseWhere(where ?? "", values)) {
        query = query.eq(condition.column, condition.value as string | number | boolean | null);
      }
      if (limitParam) query = query.limit(Number(values[Number(limitParam) - 1]));
      const { data, error } = await query;
      if (error) throw sqlError("select", table, error.message, error.code);
      return { rows: (data ?? []) as T[], rowCount: data?.length ?? 0 };
    }

    const insert = /^insert\s+into\s+([\w.]+)\s*\(([^)]+)\)\s*values\s*\(([^)]+)\)(.*)$/i.exec(sql);
    if (insert) {
      const [, table, columnList, valueList, tail] = insert;
      const columns = splitList(columnList);
      const placeholders = splitList(valueList);
      const row: Record<string, unknown> = {};
      columns.forEach((column, index) => {
        row[column] = convertJsonColumn(column, values[Number(placeholders[index].replace(/^\$/, "")) - 1]);
      });
      const conflict = /on\s+conflict\s*\(([^)]+)\)\s*do\s+(nothing|update)/i.exec(tail);
      if (!conflict) {
        const { data, error } = await this.client.from(tableName(table)).insert(row).select();
        if (error) throw sqlError("insert", table, error.message, error.code);
        return { rows: (data ?? []) as T[], rowCount: data?.length ?? 0 };
      }
      const onConflict = splitList(conflict[1]).join(",");
      const ignoreDuplicates = conflict[2].toLowerCase() === "nothing";
      if (/updated_at\s*=\s*now\(\)/i.test(tail) && ["public.users", "public.credentials"].includes(table)) {
        row.updated_at = new Date().toISOString();
      }
      const { data, error } = await this.client
        .from(tableName(table))
        .upsert(row, { onConflict, ignoreDuplicates })
        .select();
      if (error) throw sqlError("upsert", table, error.message, error.code);
      return { rows: (data ?? []) as T[], rowCount: data?.length ?? 0 };
    }

    const update = /^update\s+([\w.]+)\s+set\s+(.+?)\s+where\s+(.+)$/i.exec(sql);
    if (update) {
      const [, table, assignments, where] = update;
      const patch: Record<string, unknown> = {};
      for (const assignment of splitAssignments(assignments)) {
        if (/^updated_at\s*=\s*now\(\)$/i.test(assignment)) {
          if (["public.users", "public.credentials"].includes(table)) patch.updated_at = new Date().toISOString();
          continue;
        }
        const match = /^(\w+)\s*=\s*\$(\d+)$/i.exec(assignment);
        if (!match) throw new Error(`Unsupported REST update assignment: ${assignment}`);
        patch[match[1]] = convertJsonColumn(match[1], values[Number(match[2]) - 1]);
      }
      let query = this.client.from(tableName(table)).update(patch);
      for (const condition of parseWhere(where, values)) {
        query = query.eq(condition.column, condition.value as string | number | boolean | null);
      }
      const { data, error } = await query.select();
      if (error) throw sqlError("update", table, error.message, error.code);
      return { rows: (data ?? []) as T[], rowCount: data?.length ?? 0 };
    }

    const del = /^delete\s+from\s+([\w.]+)\s+where\s+(.+)$/i.exec(sql);
    if (del) {
      const [, table, where] = del;
      let query = this.client.from(tableName(table)).delete();
      for (const condition of parseWhere(where, values)) {
        query = query.eq(condition.column, condition.value as string | number | boolean | null);
      }
      const { data, error } = await query.select();
      if (error) throw sqlError("delete", table, error.message, error.code);
      return { rows: (data ?? []) as T[], rowCount: data?.length ?? 0 };
    }

    throw new Error(`Unsupported SQL for the REST persistence driver: ${sql}`);
  }

  async connect(): Promise<SqlClient> {
    return { query: (text, values) => this.query(text, values), release: () => undefined };
  }

  async end(): Promise<void> {
    // The HTTP client has no persistent sockets to close.
  }

  /** Equivalent of `listChangedSince`: order by (modifiedAt, id), after the given cursor. */
  private async listChangedSince<T>(values: unknown[]): Promise<SqlQueryResult<T>> {
    const [ownerId, businessId, afterModifiedAt, afterId, limit] = values;
    const { data, error } = await this.client
      .from("operations")
      .select("data")
      .eq("owner_id", ownerId as string)
      .eq("business_id", businessId as string);
    if (error) throw sqlError("select", "public.operations", error.message, error.code);

    const compare = (a: Record<string, unknown>, b: Record<string, unknown>): number =>
      Number(a.modifiedAt) - Number(b.modifiedAt) || String(a.id).localeCompare(String(b.id));
    const after =
      afterModifiedAt === null || afterModifiedAt === undefined
        ? null
        : ({ modifiedAt: afterModifiedAt, id: String(afterId ?? "") } as Record<string, unknown>);
    const items = (data ?? [])
      .map((row) => row.data as Record<string, unknown>)
      .filter((item) => (after ? compare(item, after) > 0 : true))
      .sort(compare)
      .slice(0, Number(limit))
      .map((item) => ({ data: item }) as unknown as T);
    return { rows: items, rowCount: items.length };
  }
}

const tableName = (qualified: string): string => qualified.replace(/^public\./, "");

const splitList = (input: string): string[] => input.split(",").map((part) => part.trim());

/** Splits `a = $1, b = $2, updated_at = now()` without splitting inside SQL casts/functions. */
const splitAssignments = (input: string): string[] =>
  input.split(/,\s*(?=[a-zA-Z_][\w]*\s*=)/).map((part) => part.trim());

const parseWhere = (
  clause: string,
  values: unknown[],
): { column: string; value: unknown }[] => {
  const conditions: { column: string; value: unknown }[] = [];
  const pattern = /([\w]+(?:->>[\w]+)?)\s*=\s*\$(\d+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(clause)) !== null) {
    conditions.push({ column: match[1], value: values[Number(match[2]) - 1] });
  }
  return conditions;
};

/** Repository params for jsonb columns are serialized JSON strings; PostgREST needs objects. */
const convertJsonColumn = (column: string, value: unknown): unknown => {
  if (typeof value !== "string") return value;
  if (!["data", "attempts", "recovery_attempts"].includes(column)) return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const sqlError = (operation: string, table: string, message: string, code?: string): Error =>
  new Error(`Supabase REST ${operation} on ${table} failed${code ? ` (${code})` : ""}: ${message}`);
