import { createClient, SupabaseClient } from "@supabase/supabase-js";

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** Server-side client with the service-role key. It bypasses RLS: it never leaves this process. */
export const createAdminClient = (url: string, serviceRoleKey: string): SupabaseClient =>
  createClient(url, serviceRoleKey, options);

/** Client with the public (anon) key, used to check passwords and renew sessions like the app would. */
export const createPublicClient = (url: string, anonKey: string): SupabaseClient => createClient(url, anonKey, options);
