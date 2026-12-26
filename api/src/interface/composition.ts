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
  const pool = createPool({
    databaseUrl: config.DATABASE_URL,
    supabaseUrl: config.SUPABASE_URL,
    serviceRoleKey: config.SUPABASE_SERVICE_ROLE_KEY,
    driver: config.DATABASE_DRIVER,
  });
  const admin = createAdminClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY);
  const publicClient = createPublicClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
  const identity = new SupabaseIdentityProvider(admin, publicClient, pool, {
    supabaseUrl: config.SUPABASE_URL,
    serviceRoleKey: config.SUPABASE_SERVICE_ROLE_KEY,
  });

  return {
    close: () => pool.end(),
    ports: {
      identity,
      tokens: identity,
      credentials: new PostgresCredentialRepository(pool),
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
    },
  };
}
