import { Express } from "express";
import { DsfDocuments } from "../../src/infrastructure/documents/dsf-document-generator";
import { Ports, buildContainer } from "../../src/interface/container";
import { createApp } from "../../src/interface/http/app";
import {
  FakeClock,
  InMemoryAlerts,
  FakeHasher,
  InMemoryBusinesses,
  InMemoryCategories,
  InMemoryCredentials,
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
export function createTestApp(overrides: Partial<Ports> = {}): { app: Express; ports: Ports; errors: unknown[] } {
  const identity = new InMemoryIdentityProvider();
  let counter = 0;
  const ports: Ports = {
    identity,
    tokens: identity,
    credentials: new InMemoryCredentials(),
    users: new InMemoryUsers(),
    businesses: new InMemoryBusinesses(),
    fiscalYears: new InMemoryFiscalYears(),
    operations: new InMemoryOperations(),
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
    ...overrides,
  };
  const errors: unknown[] = [];
  const app = createApp({
    container: buildContainer(ports),
    tokens: ports.tokens,
    log: (_message, error) => errors.push(error),
    limitPublicRoutes: false,
  });
  return { app, ports, errors };
}
