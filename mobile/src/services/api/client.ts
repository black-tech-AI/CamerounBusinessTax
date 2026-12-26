import { endpoints } from './endpoints';

/** Base URL of the `/v1` API, configured by EXPO_PUBLIC_API_URL. */
export const apiBaseUrl = (
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3000/v1'
).replace(/\/+$/, '');

const REQUEST_TIMEOUT_MS = 90_000;

export interface ApiErrorPayload {
  code: string;
  message: string;
  field?: string;
  issues?: { field: string; message: string }[];
  retryAfterSeconds?: number;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly field?: string;
  readonly issues?: { field: string; message: string }[];
  readonly retryAfterSeconds?: number;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.code;
    this.field = payload.field;
    this.issues = payload.issues;
    this.retryAfterSeconds = payload.retryAfterSeconds;
  }
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export type PaymentMethod = 'MTN_MOMO' | 'ORANGE_MONEY' | 'CASH';
export type TaxRegime = 'LIBERATORY_TAX' | 'SIMPLIFIED' | 'REAL';
export type FiscalYearStatus =
  | 'OPEN'
  | 'IN_PREPARATION'
  | 'BLOCKED'
  | 'READY'
  | 'GENERATED'
  | 'EXPORTED'
  | 'CLOSED';

export interface User {
  id: string;
  phone: string;
  createdAt: number;
  activeBusinessId: string | null;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  activityType: string;
  taxpayerNumber: string | null;
  regime: TaxRegime | null;
  createdAt: number;
  modifiedAt: number;
}

export interface FiscalYear {
  id: string;
  businessId: string;
  startDate: string;
  endDate: string;
  status: FiscalYearStatus;
  createdAt: number;
  modifiedAt: number;
  closedAt: number | null;
}

export interface Dashboard {
  fiscalYearId: string;
  startDate: string;
  endDate: string;
  status: FiscalYearStatus;
  totals: {
    revenue: number;
    purchases: number;
    expenses: number;
    estimatedResult: number;
  };
  treasury: {
    inflow: number;
    outflow: number;
    net: number;
    byPaymentMethod: {
      paymentMethod: PaymentMethod;
      inflow: number;
      outflow: number;
      net: number;
    }[];
  };
  monthly: {
    month: string;
    revenue: number;
    purchases: number;
    expenses: number;
    result: number;
  }[];
  spendingByCategory: {
    categoryCode: string | null;
    label: string;
    amount: number;
  }[];
  counts: {
    sales: number;
    purchases: number;
    expenses: number;
    cancelled: number;
    uncategorized: number;
    withoutReceipt: number;
  };
}

export type OperationInput =
  | {
      type: 'SALE';
      date: string;
      paymentMethod: PaymentMethod;
      categoryCode?: string | null;
      product: string;
      quantity: number;
      unitPrice: number;
      amountReceived?: number | null;
      customerName?: string | null;
      customerPhone?: string | null;
    }
  | {
      type: 'PURCHASE';
      date: string;
      paymentMethod: PaymentMethod;
      categoryCode?: string | null;
      supplier: string;
      amount: number;
      description?: string | null;
    }
  | {
      type: 'EXPENSE';
      date: string;
      paymentMethod: PaymentMethod;
      categoryCode?: string | null;
      label: string;
      amount: number;
    };

export interface OperationBase {
  id: string;
  businessId: string;
  fiscalYearId: string;
  date: string;
  amount: number;
  paymentMethod: PaymentMethod;
  categoryCode: string | null;
  receipts: { id: string; storagePath: string; contentType: string; sizeBytes: number; addedAt: number }[];
  status: 'ACTIVE' | 'CANCELLED';
  cancelledAt: number | null;
  cancelReason: string | null;
  version: number;
  lastMutationId: string | null;
  createdAt: number;
  modifiedAt: number;
}

export type Operation =
  | (OperationBase & {
      type: 'SALE';
      customerId: string | null;
      customerName: string | null;
      product: string;
      quantity: number;
      unitPrice: number;
      amountReceived: number | null;
    })
  | (OperationBase & { type: 'PURCHASE'; supplier: string; description: string | null })
  | (OperationBase & { type: 'EXPENSE'; label: string });

export interface OperationResult {
  operation: Operation;
  fiscalYearStatus: FiscalYearStatus;
}

export interface Alert {
  id: string;
  fiscalYearId: string;
  key: string;
  code: 'MISSING_TAXPAYER_NUMBER' | 'MISSING_CATEGORY' | 'MISSING_RECEIPT' | 'PAYMENT_GAP';
  severity: 'BLOCKING' | 'WARNING';
  message: string;
  operationId: string | null;
  resolved: boolean;
  createdAt: number;
  resolvedAt: number | null;
}

export interface SyncMutation {
  kind: 'CREATE' | 'UPDATE' | 'CANCEL';
  fiscalYearId?: string;
  operationId: string;
  mutationId?: string;
  reason?: string | null;
  operation?: OperationInput;
}

export interface SyncOutcome {
  index: number;
  operationId: string;
  status: 'APPLIED' | 'REJECTED';
  operation: Operation | null;
  error?: ApiErrorPayload;
  fiscalYearStatus?: FiscalYearStatus;
}

interface AuthBridge {
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  onSessionRefreshed?: (session: Session) => void;
  onUnauthorized?: () => void;
}

let authBridge: AuthBridge | null = null;
let refreshPromise: Promise<Session | null> | null = null;

export function configureApiAuth(bridge: AuthBridge): void {
  authBridge = bridge;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'AbortError') {
      throw new Error('Le serveur met trop de temps à répondre. Réessayez.');
    }
    throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion.');
  } finally {
    clearTimeout(timer);
  }
}

export async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  options: { auth?: boolean; retryOnUnauthorized?: boolean } = {}
): Promise<T> {
  const { auth = true, retryOnUnauthorized = true } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = authBridge?.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetchWithTimeout(`${apiBaseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const payload: ApiErrorPayload = data?.error ?? {
      code: 'INTERNAL',
      message: 'Une erreur est survenue. Réessayez.',
    };

    if (response.status === 401 && payload.code === 'AUTH_REQUIRED' && retryOnUnauthorized) {
      const refreshed = await refreshSession();
      if (refreshed) {
        return request<T>(method, path, body, { auth, retryOnUnauthorized: false });
      }
      authBridge?.onUnauthorized?.();
    }

    throw new ApiError(response.status, payload);
  }

  return data as T;
}

async function refreshSession(): Promise<Session | null> {
  const refreshToken = authBridge?.getRefreshToken();
  if (!refreshToken) return null;
  if (refreshPromise) return refreshPromise;

  refreshPromise = request<{ session: Session }>(
    'POST',
    endpoints.auth.refresh,
    { refreshToken },
    { auth: false, retryOnUnauthorized: false }
  )
    .then(({ session }) => {
      authBridge?.onSessionRefreshed?.(session);
      return session;
    })
    .catch(() => null)
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

export const authApi = {
  register: (phone: string, password: string) =>
    request<{ user: User; session: Session; recoveryCode: string }>(
      'POST',
      endpoints.auth.register,
      { phone, password },
      { auth: false }
    ),
  login: (phone: string, password: string) =>
    request<{ user: User; session: Session }>(
      'POST',
      endpoints.auth.login,
      { phone, password },
      { auth: false }
    ),
  refresh: (refreshToken: string) =>
    request<{ session: Session }>(
      'POST',
      endpoints.auth.refresh,
      { refreshToken },
      { auth: false }
    ),
  resetPassword: (phone: string, recoveryCode: string, newPassword: string) =>
    request<{ recoveryCode: string }>(
      'POST',
      endpoints.auth.resetPassword,
      { phone, recoveryCode, newPassword },
      { auth: false }
    ),
  logout: () => request<{ ok: true }>('POST', endpoints.auth.logout, {}),
};

export interface CreateBusinessInput {
  name: string;
  activityType: string;
  taxpayerNumber?: string | null;
  regime?: TaxRegime | null;
  firstFiscalYearStart?: string;
}

export interface MeResponse {
  user: User;
  businesses: Business[];
  activeBusinessId: string | null;
}

export const businessApi = {
  getMe: () => request<MeResponse>('GET', endpoints.me),
  createBusiness: (input: CreateBusinessInput) =>
    request<{ business: Business; fiscalYear: FiscalYear; activeBusinessId: string }>(
      'POST',
      endpoints.businesses,
      input
    ),
  updateBusiness: (
    businessId: string,
    input: Partial<Omit<CreateBusinessInput, 'firstFiscalYearStart'>>
  ) => request<Business>('PATCH', endpoints.business(businessId), input),
  selectBusiness: (businessId: string) =>
    request<{ activeBusinessId: string }>('POST', endpoints.selectBusiness(businessId), {}),
  getFiscalYears: (businessId: string) =>
    request<{ fiscalYears: FiscalYear[] }>('GET', endpoints.fiscalYears(businessId)),
  createFiscalYear: (businessId: string, startDate?: string) =>
    request<FiscalYear>('POST', endpoints.fiscalYears(businessId), startDate ? { startDate } : {}),
  deleteAccount: (password: string) =>
    request<{ ok: true }>('POST', endpoints.meDelete, { password }),
};

export const operationsApi = {
  createOperation: (
    businessId: string,
    fiscalYearId: string,
    operationId: string,
    operation: OperationInput,
    mutationId?: string
  ) =>
    request<OperationResult>('POST', endpoints.operations(businessId, fiscalYearId), {
      operationId,
      mutationId,
      operation,
    }),
  updateOperation: (
    businessId: string,
    operationId: string,
    operation: OperationInput,
    mutationId?: string
  ) =>
    request<OperationResult>('PUT', endpoints.operation(businessId, operationId), {
      mutationId,
      operation,
    }),
  cancelOperation: (businessId: string, operationId: string, reason?: string, mutationId?: string) =>
    request<OperationResult>('POST', endpoints.cancelOperation(businessId, operationId), {
      mutationId,
      reason,
    }),
  getOperation: (businessId: string, operationId: string) =>
    request<{ operation: Operation }>('GET', endpoints.operation(businessId, operationId)),
  searchOperations: (
    businessId: string,
    fiscalYearId: string,
    body: {
      limit?: number;
      offset?: number;
      filter?: Record<string, unknown>;
    } = {}
  ) =>
    request<{ items: Operation[]; total: number; nextOffset: number | null }>(
      'POST',
      endpoints.operationSearch(businessId, fiscalYearId),
      body
    ),
  getDashboard: (businessId: string, fiscalYearId: string) =>
    request<Dashboard>('GET', endpoints.dashboard(businessId, fiscalYearId)),
  getCategories: (businessId: string) =>
    request<{
      system: { code: string; label: string; type: 'SALE' | 'PURCHASE' | 'EXPENSE'; accountCode: string; custom: boolean }[];
      custom: {
        code: string;
        label: string;
        type: 'SALE' | 'PURCHASE' | 'EXPENSE';
        accountCode: string;
        custom: true;
        businessId: string;
        archived: boolean;
        createdAt: number;
        modifiedAt: number;
      }[];
    }>('GET', endpoints.categories(businessId)),
  runChecks: (businessId: string, fiscalYearId: string) =>
    request<{
      fiscalYearStatus: FiscalYearStatus;
      summary: { blocking: number; warnings: number };
      alerts: Alert[];
    }>('POST', endpoints.checks(businessId, fiscalYearId), {}),
  getAlerts: (businessId: string, fiscalYearId: string, includeResolved = false) =>
    request<{ summary: { blocking: number; warnings: number }; alerts: Alert[] }>(
      'GET',
      `${endpoints.alerts(businessId, fiscalYearId)}${includeResolved ? '?includeResolved=true' : ''}`
    ),
  sync: (businessId: string, mutations: SyncMutation[]) =>
    request<{ results: SyncOutcome[] }>('POST', endpoints.sync(businessId), { mutations }),
  getChanges: (businessId: string, cursor?: string, limit = 100) =>
    request<{
      operations: Operation[];
      cursor: string | null;
      hasMore: boolean;
      serverTime: number;
    }>(
      'GET',
      `${endpoints.changes(businessId)}?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    ),
  generateDsf: (businessId: string, fiscalYearId: string) =>
    request<{ fiscalYearStatus: 'GENERATED'; statement: Record<string, unknown> }>(
      'POST',
      endpoints.dsf(businessId, fiscalYearId),
      {}
    ),
  getDsf: (businessId: string, fiscalYearId: string) =>
    request<{ fiscalYearStatus: FiscalYearStatus; statement: Record<string, unknown> }>(
      'GET',
      endpoints.dsf(businessId, fiscalYearId)
    ),
  reopenFiscalYear: (businessId: string, fiscalYearId: string) =>
    request<{ fiscalYearStatus: 'IN_PREPARATION' }>(
      'POST',
      endpoints.reopen(businessId, fiscalYearId),
      {}
    ),
  closeFiscalYear: (businessId: string, fiscalYearId: string) =>
    request<{ fiscalYearStatus: 'CLOSED' }>('POST', endpoints.close(businessId, fiscalYearId), {}),
  exportDsf: (businessId: string, fiscalYearId: string, format: 'PDF' | 'EXCEL') =>
    request<{
      fiscalYearStatus: FiscalYearStatus;
      format: 'PDF' | 'EXCEL';
      fileName: string;
      contentType: string;
      downloadUrl: string;
      expiresInSeconds: number;
    }>('POST', endpoints.dsfExport(businessId, fiscalYearId), { format }),
};
