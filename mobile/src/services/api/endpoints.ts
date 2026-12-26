/** All backend REST paths (contract: docs/API.md). */
export const endpoints = {
  health: '/health',
  auth: {
    register: '/auth/register',
    login: '/auth/login',
    refresh: '/auth/refresh',
    resetPassword: '/auth/reset-password',
    logout: '/auth/logout',
  },
  me: '/me',
  meDelete: '/me/delete',
  businesses: '/businesses',
  business: (businessId: string) => `/businesses/${businessId}`,
  selectBusiness: (businessId: string) => `/businesses/${businessId}/select`,
  fiscalYears: (businessId: string) => `/businesses/${businessId}/fiscal-years`,
  operations: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/operations`,
  operationSearch: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/operations/search`,
  operation: (businessId: string, operationId: string) =>
    `/businesses/${businessId}/operations/${operationId}`,
  cancelOperation: (businessId: string, operationId: string) =>
    `/businesses/${businessId}/operations/${operationId}/cancel`,
  receiptsUploadUrl: '/receipts/upload-url',
  operationReceipts: (businessId: string, operationId: string) =>
    `/businesses/${businessId}/operations/${operationId}/receipts`,
  receipt: (businessId: string, operationId: string, receiptId: string) =>
    `/businesses/${businessId}/operations/${operationId}/receipts/${receiptId}`,
  dashboard: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/dashboard`,
  categories: (businessId: string) => `/businesses/${businessId}/categories`,
  category: (businessId: string, code: string) =>
    `/businesses/${businessId}/categories/${encodeURIComponent(code)}`,
  archiveCategory: (businessId: string, code: string) =>
    `/businesses/${businessId}/categories/${encodeURIComponent(code)}/archive`,
  checks: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/checks`,
  alerts: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/alerts`,
  dsf: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/dsf`,
  dsfExport: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/dsf/export`,
  reopen: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/reopen`,
  close: (businessId: string, fiscalYearId: string) =>
    `/businesses/${businessId}/fiscal-years/${fiscalYearId}/close`,
  sync: (businessId: string) => `/businesses/${businessId}/sync`,
  changes: (businessId: string) => `/businesses/${businessId}/changes`,
} as const;
