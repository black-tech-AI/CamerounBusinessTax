import { Pool } from "pg";
import { AdminIdentity, AdminRepository, AdminSessionRepository, AuditLog } from "../../application/ports/admin";
import { Admin, AdminSession, AuditEntry, AuditRecord } from "../../domain/admin/admin";
import { inTransaction } from "./pool";

interface AdminRow {
  id: string;
  email: string;
  display_name: string;
  role: Admin["role"];
  status: Admin["status"];
  totp_secret_enc: string | null;
  totp_confirmed: boolean;
  last_totp_step: string;
  attempts: Admin["attempts"];
}

const toAdmin = (row: AdminRow): Admin => ({
  id: row.id,
  email: row.email,
  displayName: row.display_name,
  role: row.role,
  status: row.status,
  totpSecretSealed: row.totp_secret_enc,
  totpConfirmed: row.totp_confirmed,
  lastTotpStep: Number(row.last_totp_step),
  attempts: row.attempts,
});

export class PostgresAdminRepository implements AdminRepository {
  constructor(private readonly pool: Pool) {}

  async find(id: string): Promise<Admin | null> {
    const { rows } = await this.pool.query<AdminRow>("select * from public.admins where id = $1", [id]);
    return rows[0] ? toAdmin(rows[0]) : null;
  }

  async findByEmail(email: string): Promise<Admin | null> {
    const { rows } = await this.pool.query<AdminRow>("select * from public.admins where email = $1", [email]);
    return rows[0] ? toAdmin(rows[0]) : null;
  }

  async create(admin: Admin, createdBy: string): Promise<boolean> {
    const done = await this.pool.query(
      `insert into public.admins (id, email, display_name, role, status, created_by)
       values ($1, $2, $3, $4, $5, $6) on conflict (email) do nothing`,
      [admin.id, admin.email, admin.displayName, admin.role, admin.status, createdBy],
    );
    return done.rowCount === 1;
  }

  async countActiveSuperAdmins(): Promise<number> {
    const { rows } = await this.pool.query<{ n: number }>(
      "select count(*)::int as n from public.admins where role = 'super_admin' and status = 'ACTIVE'",
    );
    return rows[0].n;
  }

  update(id: string, mutate: (current: Admin) => Admin): Promise<Admin | null> {
    return inTransaction(this.pool, async (client) => {
      const { rows } = await client.query<AdminRow>("select * from public.admins where id = $1 for update", [id]);
      if (!rows[0]) return null;
      const next = mutate(toAdmin(rows[0]));
      await client.query(
        `update public.admins
            set status = $2, totp_secret_enc = $3, totp_confirmed = $4, last_totp_step = $5,
                attempts = $6, role = $7, display_name = $8, updated_at = now()
          where id = $1`,
        [
          id,
          next.status,
          next.totpSecretSealed,
          next.totpConfirmed,
          next.lastTotpStep,
          JSON.stringify(next.attempts),
          next.role,
          next.displayName,
        ],
      );
      return next;
    });
  }
}

interface SessionRow {
  token_hash: string;
  admin_id: string;
  state: AdminSession["state"];
  created_at: Date;
  last_seen_at: Date;
  expires_at: Date;
}

export class PostgresAdminSessionRepository implements AdminSessionRepository {
  constructor(private readonly pool: Pool) {}

  async create(session: AdminSession, ip: string | null): Promise<void> {
    await this.pool.query(
      `insert into public.admin_sessions (token_hash, admin_id, state, created_at, last_seen_at, expires_at, ip)
       values ($1, $2, $3, to_timestamp($4 / 1000.0), to_timestamp($5 / 1000.0), to_timestamp($6 / 1000.0), $7)`,
      [session.tokenHash, session.adminId, session.state, session.createdAt, session.lastSeenAt, session.expiresAt, ip],
    );
  }

  async find(tokenHash: string): Promise<AdminSession | null> {
    const { rows } = await this.pool.query<SessionRow>("select * from public.admin_sessions where token_hash = $1", [
      tokenHash,
    ]);
    const row = rows[0];
    return row
      ? {
          tokenHash: row.token_hash,
          adminId: row.admin_id,
          state: row.state,
          createdAt: row.created_at.getTime(),
          lastSeenAt: row.last_seen_at.getTime(),
          expiresAt: row.expires_at.getTime(),
        }
      : null;
  }

  async touch(tokenHash: string, now: number): Promise<void> {
    await this.pool.query(
      "update public.admin_sessions set last_seen_at = to_timestamp($2 / 1000.0) where token_hash = $1",
      [tokenHash, now],
    );
  }

  async delete(tokenHash: string): Promise<void> {
    await this.pool.query("delete from public.admin_sessions where token_hash = $1", [tokenHash]);
  }

  async deleteAllOf(adminId: string, exceptTokenHash?: string): Promise<void> {
    await this.pool.query("delete from public.admin_sessions where admin_id = $1 and token_hash is distinct from $2", [
      adminId,
      exceptTokenHash ?? null,
    ]);
  }
}

interface AuditRow {
  id: string;
  at: Date;
  admin_id: string | null;
  admin_email: string | null;
  action: string;
  outcome: AuditEntry["outcome"];
  status_code: number | null;
  target_type: string | null;
  target_id: string | null;
  ip: string | null;
  details: AuditEntry["details"] | null;
}

export class PostgresAuditLog implements AuditLog {
  constructor(private readonly pool: Pool) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.pool.query(
      `insert into public.audit_log (admin_id, admin_email, action, outcome, status_code, target_type, target_id, ip, details)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        entry.adminId,
        entry.adminEmail,
        entry.action,
        entry.outcome,
        entry.statusCode ?? null,
        entry.targetType ?? null,
        entry.targetId ?? null,
        entry.ip ?? null,
        entry.details ? JSON.stringify(entry.details) : null,
      ],
    );
  }

  async list(options: { limit: number; beforeId?: number }): Promise<AuditRecord[]> {
    const { rows } = await this.pool.query<AuditRow>(
      `select * from public.audit_log where ($1::bigint is null or id < $1) order by id desc limit $2`,
      [options.beforeId ?? null, options.limit],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      at: row.at.getTime(),
      adminId: row.admin_id,
      adminEmail: row.admin_email,
      action: row.action,
      outcome: row.outcome,
      statusCode: row.status_code ?? undefined,
      targetType: row.target_type ?? undefined,
      targetId: row.target_id ?? undefined,
      ip: row.ip ?? undefined,
      details: row.details ?? undefined,
    }));
  }
}

export type { AdminIdentity };
