import { Pool } from "pg";
import {
  AccountControl,
  LoginContext,
  LoginEvent,
  LoginHistory,
  LoginOutcome,
  Suspension,
} from "../../application/ports/accounts";

/** Suspension of an entrepreneur's account, stored with the other server-only security data. */
export class PostgresAccountControl implements AccountControl {
  constructor(private readonly pool: Pool) {}

  async suspension(userId: string): Promise<Suspension | null> {
    const { rows } = await this.pool.query<{ at: Date; by: string; reason: string }>(
      `select suspended_at as at, suspended_by as by, suspend_reason as reason
         from public.credentials where user_id = $1 and suspended_at is not null`,
      [userId],
    );
    return rows[0] ? { at: rows[0].at.getTime(), by: rows[0].by, reason: rows[0].reason } : null;
  }

  async suspend(userId: string, suspension: Suspension): Promise<"DONE" | "ALREADY_SUSPENDED" | "NOT_FOUND"> {
    // One statement: two administrators suspending at once cannot both "win".
    const done = await this.pool.query(
      `update public.credentials
          set suspended_at = to_timestamp($2::double precision / 1000), suspended_by = $3, suspend_reason = $4,
              updated_at = now()
        where user_id = $1 and suspended_at is null`,
      [userId, suspension.at, suspension.by, suspension.reason],
    );
    if (done.rowCount === 1) return "DONE";
    return (await this.exists(userId)) ? "ALREADY_SUSPENDED" : "NOT_FOUND";
  }

  async reactivate(userId: string): Promise<"DONE" | "NOT_SUSPENDED" | "NOT_FOUND"> {
    const done = await this.pool.query(
      `update public.credentials
          set suspended_at = null, suspended_by = null, suspend_reason = null, updated_at = now()
        where user_id = $1 and suspended_at is not null`,
      [userId],
    );
    if (done.rowCount === 1) return "DONE";
    return (await this.exists(userId)) ? "NOT_SUSPENDED" : "NOT_FOUND";
  }

  private async exists(userId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query("select 1 from public.credentials where user_id = $1", [userId]);
    return rowCount === 1;
  }
}

const KEPT_PER_USER = 100;
const clip = (value: string | undefined, max: number): string | null =>
  value === undefined || value === "" ? null : value.slice(0, max);

export class PostgresLoginHistory implements LoginHistory {
  constructor(private readonly pool: Pool) {}

  async record(userId: string, result: LoginOutcome, context: LoginContext): Promise<void> {
    await this.pool.query(
      `insert into public.login_history (user_id, result, ip, user_agent, app_version) values ($1, $2, $3, $4, $5)`,
      [userId, result, clip(context.ip, 64), clip(context.userAgent, 200), clip(context.appVersion, 30)],
    );
    // Keep the table small: only the latest entries of each account are of use.
    await this.pool.query(
      `delete from public.login_history
        where user_id = $1
          and id not in (select id from public.login_history where user_id = $1 order by id desc limit $2)`,
      [userId, KEPT_PER_USER],
    );
  }

  async recent(userId: string, limit: number): Promise<LoginEvent[]> {
    const { rows } = await this.pool.query<{
      id: string;
      at: Date;
      result: LoginOutcome;
      ip: string | null;
      user_agent: string | null;
      app_version: string | null;
    }>(
      `select id, at, result, ip, user_agent, app_version
         from public.login_history where user_id = $1 order by id desc limit $2`,
      [userId, limit],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      at: row.at.getTime(),
      result: row.result,
      ip: row.ip,
      userAgent: row.user_agent,
      appVersion: row.app_version,
    }));
  }
}
