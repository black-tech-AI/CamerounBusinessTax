import { z } from "zod";

const configSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    /** Supabase pooler connection string (Dashboard > Connect). */
    DATABASE_URL: z.string().min(1),
    SUPABASE_URL: z.string().url(),
    /** Public key: only used to check passwords and renew sessions. */
    SUPABASE_ANON_KEY: z.string().min(1),
    /** Server-only key. Never sent to the app, never committed. */
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
    /** Exact origins (comma separated) of the web portal allowed to call `/v1/admin` from a browser. Empty = none. */
    ADMIN_ALLOWED_ORIGINS: z
      .string()
      .optional()
      .transform((value) =>
        (value ?? "")
          .split(",")
          .map((origin) => origin.trim().replace(/\/$/, ""))
          .filter((origin) => origin !== ""),
      ),
    /** 32 random bytes in base64: protects the administrators' TOTP secrets. Unset = admin portal disabled. */
    ADMIN_ENCRYPTION_KEY: z
      .string()
      .optional()
      .refine((value) => value === undefined || Buffer.from(value, "base64").length === 32, {
        message: "must be 32 bytes encoded in base64",
      }),
    /** Mobile-money collection with Campay (DECISIONS D53). Off unless set to "true". */
    PAYMENTS_ENABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    /** `https://demo.campay.net` = fake money (the only environment this project uses). */
    CAMPAY_BASE_URL: z.string().url().default("https://demo.campay.net"),
    CAMPAY_USERNAME: z.string().optional(),
    CAMPAY_PASSWORD: z.string().optional(),
    /** Key of the application's webhook (checks the callback signature). */
    CAMPAY_WEBHOOK_KEY: z.string().optional(),
    /** Random secret placed in the callback URL registered at Campay (`?k=...`). */
    CAMPAY_CALLBACK_SECRET: z.string().min(16).optional(),
  })
  .superRefine((config, ctx) => {
    if (!config.PAYMENTS_ENABLED) return;
    for (const name of ["CAMPAY_USERNAME", "CAMPAY_PASSWORD", "CAMPAY_CALLBACK_SECRET"] as const) {
      if (!config[name]) ctx.addIssue({ code: "custom", path: [name], message: "required when PAYMENTS_ENABLED=true" });
    }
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
