import { Express } from "express";
import { DsfDocuments } from "../../src/infrastructure/documents/dsf-document-generator";
import { Ports, buildContainer } from "../../src/interface/container";
import { createApp } from "../../src/interface/http/app";
import { createAdminPorts } from "./admin";
import { createPaymentPorts } from "./payments";
import {
  FakeClock,
  InMemoryAlerts,
  FakeHasher,
  InMemoryBusinesses,
  InMemoryCategories,
  InMemoryAccountControl,
  InMemoryCredentials,
  InMemoryLoginHistory,
  InMemoryCustomers,
  InMemoryDsf,
  InMemoryExportStorage,
  InMemoryFiscalYears,
  InMemoryIdentityProvider,
  InMemoryOperations,
  InMemoryReceiptStorage,
  InMemoryUsers,
  SequentialRecoveryCodes,
} from "./in-memory";

/** Real use cases and real Express app, wired to in-memory ports (tests only). */
export function createTestApp(overrides: Partial<Ports> = {}): {
  app: Express;
  ports: Ports;
  errors: unknown[];
  adminParts: ReturnType<typeof createAdminPorts>;
  paymentParts: ReturnType<typeof createPaymentPorts>;
} {
  const adminParts = createAdminPorts();
  const operations = new InMemoryOperations();
  const paymentParts = createPaymentPorts(operations);
  const identity = new InMemoryIdentityProvider();
  const credentials = new InMemoryCredentials();
  let counter = 0;
  const ports: Ports = {
    identity,
    tokens: identity,
    credentials,
    accounts: new InMemoryAccountControl(() => credentials.store.keys()),
    loginHistory: new InMemoryLoginHistory(),
    users: new InMemoryUsers(),
    businesses: new InMemoryBusinesses(),
    fiscalYears: new InMemoryFiscalYears(),
    operations,
    categories: new InMemoryCategories(),
    customers: new InMemoryCustomers(),
    alerts: new InMemoryAlerts(),
    dsf: new InMemoryDsf(),
    generator: new DsfDocuments(),
    exports: new InMemoryExportStorage(),
    storage: new InMemoryReceiptStorage(),
    hasher: new FakeHasher(),
    recoveryCodes: new SequentialRecoveryCodes(),
    clock: new FakeClock(),
    ids: { next: () => `generated-id-${(counter += 1)}` },
    admin: adminParts.ports,
    payments: paymentParts.ports,
    ...overrides,
  };
  const errors: unknown[] = [];
  const app = createApp({
    container: buildContainer(ports),
    tokens: ports.tokens,
    log: (_message, error) => errors.push(error),
    limitPublicRoutes: false,
  });
  return { app, ports, errors, adminParts, paymentParts };
}
