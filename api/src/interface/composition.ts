import {
  PostgresAdminRepository,
  PostgresAdminSessionRepository,
  PostgresAuditLog,
} from "../infrastructure/postgres/admin-repositories";
import { AesSecretBox, RandomSessionTokens } from "../infrastructure/security/secret-box";
import { Rfc6238Totp } from "../infrastructure/security/totp";
import { PostgresAccountControl, PostgresLoginHistory } from "../infrastructure/postgres/account-repositories";
import { PostgresAdminDirectory } from "../infrastructure/postgres/admin-directory";
import { SupabaseAdminIdentity } from "../infrastructure/supabase/supabase-admin-identity";
import { CampayPaymentProvider } from "../infrastructure/campay/campay-payment-provider";
import { PostgresPaymentRequestRepository } from "../infrastructure/postgres/payment-repositories";
import { PostgresCredentialRepository, PostgresUserRepository } from "../infrastructure/postgres/auth-repositories";
import {
  PostgresAlertRepository,
  PostgresBusinessRepository,
  PostgresCategoryRepository,
  PostgresCustomerRepository,
  PostgresDsfRepository,
  PostgresFiscalYearRepository,
  PostgresOperationRepository,
} from "../infrastructure/postgres/document-repositories";
import { createPool } from "../infrastructure/postgres/pool";
import { DsfDocuments } from "../infrastructure/documents/dsf-document-generator";
import { ScryptPasswordHasher } from "../infrastructure/security/scrypt-password-hasher";
import { createAdminClient, createPublicClient } from "../infrastructure/supabase/clients";
import { SupabaseExportStorage } from "../infrastructure/supabase/supabase-export-storage";
import { SupabaseIdentityProvider } from "../infrastructure/supabase/supabase-identity-provider";
import { SupabaseReceiptStorage } from "../infrastructure/supabase/supabase-receipt-storage";
import { CryptoRecoveryCodeGenerator, SystemClock, UuidGenerator } from "../infrastructure/system";
import { Config } from "./config";
import { Ports } from "./container";

/** The real adapters: Supabase Auth, PostgreSQL and Storage. Nothing here is simulated. */
export function buildProductionPorts(config: Config): { ports: Ports; close: () => Promise<void> } {
  const pool = createPool(config.DATABASE_URL);
  const admin = createAdminClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY);
  const publicClient = createPublicClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
  const identity = new SupabaseIdentityProvider(admin, publicClient, pool);

  return {
    close: () => pool.end(),
    ports: {
      identity,
      tokens: identity,
      credentials: new PostgresCredentialRepository(pool),
      accounts: new PostgresAccountControl(pool),
      loginHistory: new PostgresLoginHistory(pool),
      users: new PostgresUserRepository(pool),
      businesses: new PostgresBusinessRepository(pool),
      fiscalYears: new PostgresFiscalYearRepository(pool),
      operations: new PostgresOperationRepository(pool),
      categories: new PostgresCategoryRepository(pool),
      customers: new PostgresCustomerRepository(pool),
      alerts: new PostgresAlertRepository(pool),
      dsf: new PostgresDsfRepository(pool),
      generator: new DsfDocuments(),
      exports: new SupabaseExportStorage(admin),
      storage: new SupabaseReceiptStorage(admin),
      hasher: new ScryptPasswordHasher(),
      recoveryCodes: new CryptoRecoveryCodeGenerator(),
      clock: new SystemClock(),
      ids: new UuidGenerator(),
      admin: config.ADMIN_ENCRYPTION_KEY
        ? {
            admins: new PostgresAdminRepository(pool),
            sessions: new PostgresAdminSessionRepository(pool),
            audit: new PostgresAuditLog(pool),
            identity: new SupabaseAdminIdentity(admin, publicClient, pool),
            totp: new Rfc6238Totp(),
            box: new AesSecretBox(config.ADMIN_ENCRYPTION_KEY),
            tokens: new RandomSessionTokens(),
            directory: new PostgresAdminDirectory(pool),
          }
        : undefined,
      payments:
        config.PAYMENTS_ENABLED && config.CAMPAY_USERNAME && config.CAMPAY_PASSWORD && config.CAMPAY_CALLBACK_SECRET
          ? {
              provider: new CampayPaymentProvider({
                baseUrl: config.CAMPAY_BASE_URL,
                username: config.CAMPAY_USERNAME,
                password: config.CAMPAY_PASSWORD,
                webhookKey: config.CAMPAY_WEBHOOK_KEY,
              }),
              requests: new PostgresPaymentRequestRepository(pool),
              settings: {
                provider: "CAMPAY",
                demo: new URL(config.CAMPAY_BASE_URL).hostname.startsWith("demo."),
                currency: "XAF",
              },
              callbackSecret: config.CAMPAY_CALLBACK_SECRET,
            }
          : undefined,
    },
  };
}
