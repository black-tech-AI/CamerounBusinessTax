import type { SqlPool } from "./pool";
import { Credential, CredentialRepository, UserRepository } from "../../application/ports/auth";
import { User } from "../../domain/auth/user";
import { inTransaction } from "./pool";

interface CredentialRow {
  user_id: string;
  recovery_code_hash: string;
  attempts: Credential["attempts"];
  recovery_attempts: Credential["attempts"];
}

const toCredential = (row: CredentialRow): Credential => ({
  userId: row.user_id,
  recoveryCodeHash: row.recovery_code_hash,
  attempts: row.attempts,
  recoveryAttempts: row.recovery_attempts,
});

export class PostgresCredentialRepository implements CredentialRepository {
  constructor(private readonly pool: SqlPool) {}

  async find(userId: string): Promise<Credential | null> {
    const { rows } = await this.pool.query<CredentialRow>("select * from public.credentials where user_id = $1", [
      userId,
    ]);
    return rows[0] ? toCredential(rows[0]) : null;
  }

  async createIfAbsent(credential: Credential): Promise<boolean> {
    // The credential references the profile row, which Register saves after: create a bare one first.
    const result = await inTransaction(this.pool, async (client) => {
      await client.query(`insert into public.users (id, data) values ($1, $2) on conflict (id) do nothing`, [
        credential.userId,
        JSON.stringify({ id: credential.userId, pending: true }),
      ]);
      return client.query(
        `insert into public.credentials (user_id, recovery_code_hash, attempts, recovery_attempts)
         values ($1, $2, $3, $4) on conflict (user_id) do nothing`,
        [
          credential.userId,
          credential.recoveryCodeHash,
          JSON.stringify(credential.attempts),
          JSON.stringify(credential.recoveryAttempts),
        ],
      );
    });
    return result.rowCount === 1;
  }

  /** Row lock (`for update`): concurrent attempts are counted one after the other, never lost. */
  update(userId: string, mutate: (current: Credential) => Credential): Promise<Credential | null> {
    return inTransaction(this.pool, async (client) => {
      const { rows } = await client.query<CredentialRow>(
        "select * from public.credentials where user_id = $1 for update",
        [userId],
      );
      if (!rows[0]) return null;
      const next = mutate(toCredential(rows[0]));
      await client.query(
        `update public.credentials
            set recovery_code_hash = $2, attempts = $3, recovery_attempts = $4, updated_at = now()
          where user_id = $1`,
        [userId, next.recoveryCodeHash, JSON.stringify(next.attempts), JSON.stringify(next.recoveryAttempts)],
      );
      return next;
    });
  }
}

export class PostgresUserRepository implements UserRepository {
  constructor(private readonly pool: SqlPool) {}

  async find(userId: string): Promise<User | null> {
    const { rows } = await this.pool.query<{ data: User & { pending?: boolean } }>(
      "select data from public.users where id = $1",
      [userId],
    );
    // A row marked `pending` is the placeholder created with the credential: no profile yet.
    return rows[0] && !rows[0].data.pending ? rows[0].data : null;
  }

  async save(user: User): Promise<void> {
    await this.pool.query(
      `insert into public.users (id, data) values ($1, $2)
       on conflict (id) do update set data = excluded.data, updated_at = now()`,
      [user.id, JSON.stringify(user)],
    );
  }
}
