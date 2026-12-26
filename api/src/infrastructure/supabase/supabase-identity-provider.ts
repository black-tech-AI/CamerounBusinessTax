import { SupabaseClient } from "@supabase/supabase-js";
import type { SqlPool } from "../postgres/pool";
import { IdentityProvider, Session, TokenVerifier } from "../../application/ports/auth";
import { conflictError } from "../../domain/shared/errors";

type AuthSession = { access_token: string; refresh_token: string; expires_in: number };

const toSession = (session: AuthSession): Session => ({
  accessToken: session.access_token,
  refreshToken: session.refresh_token,
  expiresIn: session.expires_in,
});

/**
 * Supabase Auth holds the identities and the passwords. The Phone provider needs a paid SMS
 * service, so each phone number is mapped to a technical, never-mailed address
 * (`237699123456@phone.cbt.local`) created already confirmed (DECISIONS D41). The real phone
 * number lives in `public.users`; users and the mobile app never see the technical address.
 */
const technicalEmail = (phone: string): string => `${phone.replace(/^\+/, "")}@phone.cbt.local`;

export class SupabaseIdentityProvider implements IdentityProvider, TokenVerifier {
  constructor(
    private readonly admin: SupabaseClient,
    private readonly publicClient: SupabaseClient,
    private readonly pool: SqlPool,
    private readonly restAuth: { supabaseUrl: string; serviceRoleKey: string },
  ) {}

  async findUserIdByPhone(phone: string): Promise<string | null> {
    // The technical email lives only in auth.users; the profile row stores the real phone number.
    const { rows } = await this.pool.query<{ id: string }>(
      "select id from public.users where data->>phone = $1 limit 1",
      [phone],
    );
    return rows[0]?.id ?? null;
  }

  async createUser(phone: string, password: string): Promise<string> {
    const { data, error } = await this.admin.auth.admin.createUser({
      email: technicalEmail(phone),
      password,
      email_confirm: true,
    });
    if (error || !data.user) {
      if (error?.code === "email_exists") {
        throw conflictError("PHONE_ALREADY_REGISTERED", "Un compte existe déjà avec ce numéro", { field: "phone" });
      }
      throw error ?? new Error("Supabase did not return the created user");
    }
    return data.user.id;
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const { error } = await this.admin.auth.admin.updateUserById(userId, { password });
    if (error) throw error;
  }

  async signIn(phone: string, password: string): Promise<Session | null> {
    const { data, error } = await this.publicClient.auth.signInWithPassword({
      email: technicalEmail(phone),
      password,
    });
    if (error) {
      if (error.code === "invalid_credentials") return null;
      throw error;
    }
    return data.session ? toSession(data.session) : null;
  }

  async refresh(refreshToken: string): Promise<Session | null> {
    const { data, error } = await this.publicClient.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.session) return null;
    return toSession(data.session);
  }

  async deleteUser(userId: string): Promise<void> {
    const { error } = await this.admin.auth.admin.deleteUser(userId);
    if (error) throw error;
  }

  async revokeSessions(userId: string): Promise<void> {
    // GoTrue's admin logout revokes every session (and refresh token) of the user over HTTPS.
    const response = await fetch(`${this.restAuth.supabaseUrl}/auth/v1/admin/users/${userId}/logout`, {
      method: "POST",
      headers: {
        apikey: this.restAuth.serviceRoleKey,
        Authorization: `Bearer ${this.restAuth.serviceRoleKey}`,
      },
    });
    if (!response.ok && response.status !== 404) {
      throw new Error(`Supabase admin logout failed (${response.status}): ${await response.text()}`);
    }
  }

  /** Asks Supabase Auth, which also rejects tokens of revoked sessions. */
  async verify(accessToken: string): Promise<string | null> {
    const { data, error } = await this.admin.auth.getUser(accessToken);
    return error || !data.user ? null : data.user.id;
  }
}
