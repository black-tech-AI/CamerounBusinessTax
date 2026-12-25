import {
  AdminIdentity,
  AdminRepository,
  AdminSessionRepository,
  AuditLog,
  SecretBox,
  SessionTokens,
  TotpService,
} from "../application/ports/admin";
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
import { PaymentProvider, PaymentRequestRepository, PaymentsSettings } from "../application/ports/payments";
import { GetPaymentStatus, HandlePaymentCallback, RequestPayment } from "../application/use-cases/payments/payments";
import { Clock, IdGenerator, PasswordHasher, RecoveryCodeGenerator } from "../application/ports/system";
import {
  AdminChangePassword,
  AdminEnrolTotp,
  AdminLogin,
  AdminLogout,
  AdminVerifyTotp,
  AuthenticateAdmin,
} from "../application/use-cases/admin/auth";
import { ListAuditLog } from "../application/use-cases/admin/audit";
import {
  AdminGetOverview,
  AdminSearchPlatform,
  AdminListUsers,
  AdminGetUser,
  AdminListBusinesses,
  AdminGetBusiness,
  AdminListFiscalYears,
  AdminListDsfTracking,
  AdminListOperations,
  AdminGetOperationDetail,
  AdminListAlerts,
  AdminListPayments,
  AdminListAdmins,
} from "../application/use-cases/admin/directory";
import {
  AdminLockUser,
  AdminLoginHistory,
  AdminReactivateUser,
  AdminSuspendUser,
  AdminUnlockUser,
} from "../application/use-cases/admin/accounts";
import {
  AdminCreateAdmin,
  AdminResetAdminPassword,
  AdminResetTotp,
  AdminSetAdminStatus,
  AdminUpdateAdmin,
} from "../application/use-cases/admin/management";
import { AccountControl, LoginHistory } from "../application/ports/accounts";
import { AdminDirectory } from "../application/ports/admin-directory";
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

/** Back-office adapters. Absent when `ADMIN_ENCRYPTION_KEY` is not configured: the portal is then disabled. */
export interface AdminPorts {
  admins: AdminRepository;
  sessions: AdminSessionRepository;
  audit: AuditLog;
  identity: AdminIdentity;
  totp: TotpService;
  box: SecretBox;
  tokens: SessionTokens;
  /** Read-only views for the consultation screens (DECISIONS D54). */
  directory: AdminDirectory;
}

/** Payment adapters. Absent when `PAYMENTS_ENABLED` is not "true": the payment routes then answer 404. */
export interface PaymentPorts {
  provider: PaymentProvider;
  requests: PaymentRequestRepository;
  settings: PaymentsSettings;
  /** Secret expected in the callback URL (`?k=`). */
  callbackSecret: string;
}

/** Everything the use cases need from the outside world. Production and tests plug in their own. */
export interface Ports {
  identity: IdentityProvider;
  tokens: TokenVerifier;
  credentials: CredentialRepository;
  /** Suspension of accounts and sign-in history (DECISIONS D55). */
  accounts: AccountControl;
  loginHistory: LoginHistory;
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
  admin?: AdminPorts;
  payments?: PaymentPorts;
}

/** Composition: wires every use case to the ports. */
export function buildContainer(ports: Ports) {
  const { identity, credentials, accounts, loginHistory } = ports;
  const { users, businesses, fiscalYears, operations, categories, customers } = ports;
  const { alerts, dsf, generator, exports, storage, hasher, recoveryCodes, clock, ids } = ports;
  const operationDeps = { businesses, fiscalYears, operations, categories, customers, ids, clock };
  const receiptDeps = { businesses, fiscalYears, operations, storage, clock };

  const createOperation = new CreateOperation(operationDeps);
  const updateOperation = new UpdateOperation(operationDeps);
  const cancelOperation = new CancelOperation(operationDeps);

  const admin = ports.admin
    ? buildAdminContainer(ports.admin, clock, {
        fiscalYears,
        operations,
        categories,
        credentials,
        accounts,
        loginHistory,
        identity,
      })
    : null;

  const payments = ports.payments
    ? (() => {
        const deps = { businesses, fiscalYears, operations, clock, ...ports.payments };
        return {
          settings: ports.payments.settings,
          callbackSecret: ports.payments.callbackSecret,
          request: new RequestPayment(deps),
          status: new GetPaymentStatus(deps),
          callback: new HandlePaymentCallback(deps),
        };
      })()
    : null;

  return {
    admin,
    payments,
    accounts,
    register: new Register({ identity, credentials, users, hasher, recoveryCodes, clock }),
    login: new Login({ identity, credentials, users, accounts, history: loginHistory, clock }),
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

function buildAdminContainer(
  ports: AdminPorts,
  clock: Clock,
  shared: {
    fiscalYears: FiscalYearRepository;
    operations: OperationRepository;
    categories: CategoryRepository;
    credentials: CredentialRepository;
    accounts: AccountControl;
    loginHistory: LoginHistory;
    identity: IdentityProvider;
  },
) {
  const { admins, sessions, audit, identity, totp, box, tokens, directory } = ports;
  const reading = { directory, clock };
  const acting = {
    credentials: shared.credentials,
    accounts: shared.accounts,
    identity: shared.identity,
    clock,
  };
  const base = { admins, sessions, audit, tokens, clock };
  return {
    login: new AdminLogin({ ...base, identity }),
    enrolTotp: new AdminEnrolTotp({ ...base, totp, box }),
    verifyTotp: new AdminVerifyTotp({ ...base, totp, box }),
    authenticate: new AuthenticateAdmin(base),
    logout: new AdminLogout(base),
    changePassword: new AdminChangePassword({ ...base, identity }),
    listAuditLog: new ListAuditLog({ audit }),
    getOverview: new AdminGetOverview(reading),
    searchPlatform: new AdminSearchPlatform(reading),
    listUsers: new AdminListUsers(reading),
    getUser: new AdminGetUser(reading),
    listBusinesses: new AdminListBusinesses(reading),
    getBusiness: new AdminGetBusiness({ ...reading, ...shared }),
    listFiscalYears: new AdminListFiscalYears(reading),
    listDsfTracking: new AdminListDsfTracking(reading),
    listOperations: new AdminListOperations(reading),
    getOperationDetail: new AdminGetOperationDetail({ ...reading, operations: shared.operations }),
    listAlerts: new AdminListAlerts(reading),
    listPayments: new AdminListPayments(reading),
    listAdmins: new AdminListAdmins(reading),
    lockUser: new AdminLockUser(acting),
    unlockUser: new AdminUnlockUser(acting),
    suspendUser: new AdminSuspendUser(acting),
    reactivateUser: new AdminReactivateUser(acting),
    loginHistory: new AdminLoginHistory({ directory, history: shared.loginHistory }),
    createAdmin: new AdminCreateAdmin({ admins, sessions, identity }),
    updateAdmin: new AdminUpdateAdmin({ admins, sessions }),
    setAdminStatus: new AdminSetAdminStatus({ admins, sessions }),
    resetAdminTotp: new AdminResetTotp({ admins, sessions }),
    resetAdminPassword: new AdminResetAdminPassword({ admins, sessions, identity }),
    audit,
  };
}

export type AdminContainer = NonNullable<Container["admin"]>;
