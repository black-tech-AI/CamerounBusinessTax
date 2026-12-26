import { z } from "zod";

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  /** Supabase pooler connection string (Dashboard > Connect), used when DATABASE_DRIVER=pg. */
  DATABASE_URL: z.string().min(1),
  /** `rest` (default) goes through Supabase's HTTPS Data API; `pg` uses the native pool. */
  DATABASE_DRIVER: z.enum(["rest", "pg"]).default("rest"),
  SUPABASE_URL: z.string().url(),
  /** Public key: only used to check passwords and renew sessions. */
  SUPABASE_ANON_KEY: z.string().min(1),
  /** Server-only key. Never sent to the app, never committed. */
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

export type Config = z.infer<typeof configSchema>;

/** Reads the environment once, at start-up, and fails with a readable list of what is missing. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    const missing = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid configuration (${missing}). See .env.example.`);
  }
  return result.data;
}
