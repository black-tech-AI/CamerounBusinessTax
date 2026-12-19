import { CredentialRepository, IdentityProvider, TokenVerifier, UserRepository } from "../application/ports/auth";
import { BusinessRepository, FiscalYearRepository } from "../application/ports/business";
import {
  AlertRepository,
  CategoryRepository,
  CustomerRepository,
  DsfDocumentGenerator,
  DsfRepository,
  ExportStorage,
  OperationRepository,
  ReceiptStorage,
} from "../application/ports/operations";
import { Clock, IdGenerator, PasswordHasher, RecoveryCodeGenerator } from "../application/ports/system";
import { DeleteAccount } from "../application/use-cases/auth/delete-account";
import { Login } from "../application/use-cases/auth/login";
import { Logout } from "../application/use-cases/auth/logout";
import { RefreshSession } from "../application/use-cases/auth/refresh-session";
import { Register } from "../application/use-cases/auth/register";
import { ResetPassword } from "../application/use-cases/auth/reset-password";
import { ListAlerts, RunChecks } from "../application/use-cases/checks/checks";
import { ExportDsf } from "../application/use-cases/checks/export-dsf";
import { CloseFiscalYear, GenerateDsf, GetDsf, ReopenFiscalYear } from "../application/use-cases/checks/dsf";
import { CreateBusiness } from "../application/use-cases/business/create-business";
import { ListFiscalYears, OpenFiscalYear } from "../application/use-cases/business/fiscal-years";
import { GetProfile } from "../application/use-cases/business/list-businesses";
import { SelectBusiness } from "../application/use-cases/business/select-business";
import { UpdateBusiness } from "../application/use-cases/business/update-business";
import {
  ArchiveCategory,
  CreateCategory,
  ListCategories,
  RenameCategory,
} from "../application/use-cases/operations/categories";
import { CreateOperation } from "../application/use-cases/operations/create-operation";
import { GetDashboard, GetOperation, ListOperations } from "../application/use-cases/operations/queries";
import { AddReceipt, RemoveReceipt, RequestReceiptUpload } from "../application/use-cases/operations/receipts";
import { PullChanges, SyncOperations } from "../application/use-cases/sync/sync";
import { CancelOperation, UpdateOperation } from "../application/use-cases/operations/update-operation";

/** Everything the use cases need from the outside world. Production and tests plug in their own. */
export interface Ports {
  identity: IdentityProvider;
  tokens: TokenVerifier;
  credentials: CredentialRepository;
  users: UserRepository;
  businesses: BusinessRepository;
  fiscalYears: FiscalYearRepository;
  operations: OperationRepository;
  categories: CategoryRepository;
  customers: CustomerRepository;
  alerts: AlertRepository;
  dsf: DsfRepository;
  generator: DsfDocumentGenerator;
  exports: ExportStorage;
  storage: ReceiptStorage;
  hasher: PasswordHasher;
  recoveryCodes: RecoveryCodeGenerator;
  clock: Clock;
  ids: IdGenerator;
}

/** Composition: wires every use case to the ports. */
export function buildContainer(ports: Ports) {
  const { identity, credentials, users, businesses, fiscalYears, operations, categories, customers } = ports;
  const { alerts, dsf, generator, exports, storage, hasher, recoveryCodes, clock, ids } = ports;
  const operationDeps = { businesses, fiscalYears, operations, categories, customers, ids, clock };
  const receiptDeps = { businesses, fiscalYears, operations, storage, clock };

  const createOperation = new CreateOperation(operationDeps);
  const updateOperation = new UpdateOperation(operationDeps);
  const cancelOperation = new CancelOperation(operationDeps);

  return {
    register: new Register({ identity, credentials, users, hasher, recoveryCodes, clock }),
    login: new Login({ identity, credentials, users, clock }),
    refreshSession: new RefreshSession({ identity }),
    resetPassword: new ResetPassword({ identity, credentials, hasher, recoveryCodes, clock }),
    logout: new Logout({ identity }),
    deleteAccount: new DeleteAccount({ identity, credentials, users, receipts: storage, exports, clock }),
    getProfile: new GetProfile({ users, businesses }),
    createBusiness: new CreateBusiness({ businesses, fiscalYears, users, ids, clock }),
    updateBusiness: new UpdateBusiness({ businesses, clock }),
    selectBusiness: new SelectBusiness({ users, businesses }),
    listFiscalYears: new ListFiscalYears({ businesses, fiscalYears }),
    openFiscalYear: new OpenFiscalYear({ businesses, fiscalYears, ids, clock }),
    createOperation,
    updateOperation,
    cancelOperation,
    syncOperations: new SyncOperations({ businesses, operations, createOperation, updateOperation, cancelOperation }),
    pullChanges: new PullChanges({ businesses, operations, clock }),
    getOperation: new GetOperation({ businesses, operations }),
    listOperations: new ListOperations({ businesses, fiscalYears, operations }),
    requestReceiptUpload: new RequestReceiptUpload({ storage, ids }),
    addReceipt: new AddReceipt(receiptDeps),
    removeReceipt: new RemoveReceipt(receiptDeps),
    getDashboard: new GetDashboard({ businesses, fiscalYears, operations, categories }),
    runChecks: new RunChecks({ businesses, fiscalYears, operations, alerts, clock }),
    generateDsf: new GenerateDsf({ businesses, fiscalYears, operations, categories, alerts, dsf, clock }),
    exportDsf: new ExportDsf({ businesses, fiscalYears, dsf, generator, storage: exports, clock }),
    getDsf: new GetDsf({ businesses, fiscalYears, dsf }),
    reopenFiscalYear: new ReopenFiscalYear({ businesses, fiscalYears, clock }),
    closeFiscalYear: new CloseFiscalYear({ businesses, fiscalYears, clock }),
    listAlerts: new ListAlerts({ businesses, fiscalYears, alerts }),
    listCategories: new ListCategories({ businesses, categories }),
    createCategory: new CreateCategory({ businesses, categories, ids, clock }),
    renameCategory: new RenameCategory({ businesses, categories, clock }),
    archiveCategory: new ArchiveCategory({ businesses, categories, clock }),
  };
}

export type Container = ReturnType<typeof buildContainer>;
