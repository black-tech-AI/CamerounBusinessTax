import { SupabaseClient } from "@supabase/supabase-js";
import { Pool } from "pg";
import { AdminIdentity } from "../../application/ports/admin";

/**
 * Supabase Auth checks the administrators' passwords (real e-mail addresses). The Supabase session
 * created by a check is deleted at once: the back-office uses its own sessions, opened only after
 * the second factor (DECISIONS D51), so a Supabase token never gives access to the portal.
 */
export class SupabaseAdminIdentity implements AdminIdentity {
  constructor(
    private readonly admin: SupabaseClient,
    private readonly publicClient: SupabaseClient,
    private readonly pool: Pool,
  ) {}

  async verifyPassword(email: string, password: string): Promise<boolean> {
    const { data, error } = await this.publicClient.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === "invalid_credentials") return false;
      throw error;
    }
    if (data.user) await this.pool.query("delete from auth.sessions where user_id = $1", [data.user.id]);
    return true;
  }

  async setPassword(adminId: string, password: string): Promise<void> {
    const { error } = await this.admin.auth.admin.updateUserById(adminId, { password });
    if (error) throw error;
  }
}
