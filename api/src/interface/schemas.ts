import { z } from "zod";

/**
 * Shape checks only: "is this a string?". Business rules (phone format, password strength,
 * amounts, dates...) are enforced by the domain, with their own French messages.
 */
const text = z.string();
const optionalText = z.string().nullable().optional();

export const registerSchema = z.object({ phone: text, password: text });
export const loginSchema = z.object({ phone: text, password: text });
export const resetPasswordSchema = z.object({ phone: text, recoveryCode: text, newPassword: text });
export const refreshSchema = z.object({ refreshToken: text });
export const receiptUploadSchema = z.object({ contentType: text });
export const noInputSchema = z.object({});

const businessFields = {
  name: text,
  activityType: text,
  taxpayerNumber: optionalText,
  regime: optionalText,
};

export const createBusinessSchema = z.object({
  ...businessFields,
  firstFiscalYearStart: text.optional(),
});

export const updateBusinessSchema = z.object({
  businessId: text,
  name: text.optional(),
  activityType: text.optional(),
  taxpayerNumber: optionalText,
  regime: optionalText,
});

export const businessIdSchema = z.object({ businessId: text });
export const openFiscalYearSchema = z.object({ businessId: text, startDate: text.optional() });

// ---------------------------------------------------------------- operations

const operationCommon = {
  date: text,
  paymentMethod: text,
  categoryCode: optionalText,
};

/** The three kinds of operation share a `type` discriminator; the domain checks the values. */
export const operationInputSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("SALE"),
    ...operationCommon,
    product: text,
    quantity: z.number(),
    unitPrice: z.number(),
    amountReceived: z.number().nullable().optional(),
    customerName: optionalText,
    customerPhone: optionalText,
  }),
  z.object({
    type: z.literal("PURCHASE"),
    ...operationCommon,
    supplier: text,
    amount: z.number(),
    description: optionalText,
  }),
  z.object({ type: z.literal("EXPENSE"), ...operationCommon, label: text, amount: z.number() }),
]);

const mutationId = text.nullable().optional();

export const createOperationSchema = z.object({
  businessId: text,
  fiscalYearId: text,
  operationId: text,
  mutationId,
  operation: operationInputSchema,
});

export const updateOperationSchema = z.object({
  businessId: text,
  operationId: text,
  mutationId,
  operation: operationInputSchema,
});

export const cancelOperationSchema = z.object({
  businessId: text,
  operationId: text,
  mutationId,
  reason: optionalText,
});

export const operationRefSchema = z.object({ businessId: text, operationId: text });
export const addReceiptSchema = z.object({ businessId: text, operationId: text, storagePath: text });
export const removeReceiptSchema = z.object({ businessId: text, operationId: text, receiptId: text });

export const listOperationsSchema = z.object({
  businessId: text,
  fiscalYearId: text,
  filter: z
    .object({
      type: z.enum(["SALE", "PURCHASE", "EXPENSE"]).optional(),
      status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
      categoryCode: text.optional(),
      paymentMethod: z.enum(["MTN_MOMO", "ORANGE_MONEY", "CASH"]).optional(),
      dateFrom: text.optional(),
      dateTo: text.optional(),
      minAmount: z.number().optional(),
      maxAmount: z.number().optional(),
      hasReceipt: z.boolean().optional(),
      query: text.optional(),
    })
    .optional(),
  limit: z.number().optional(),
  offset: z.number().optional(),
});

export const fiscalYearRefSchema = z.object({ businessId: text, fiscalYearId: text });

// ---------------------------------------------------------------- categories

const categoryType = z.enum(["SALE", "PURCHASE", "EXPENSE"]);
export const createCategorySchema = z.object({
  businessId: text,
  label: text,
  type: categoryType,
  accountCode: text,
});
export const renameCategorySchema = z.object({ businessId: text, categoryCode: text, label: text });
export const categoryRefSchema = z.object({ businessId: text, categoryCode: text });

export const alertsQuerySchema = z.object({
  businessId: text,
  fiscalYearId: text,
  includeResolved: z.enum(["true", "false"]).optional(),
});

export const exportDsfSchema = z.object({ businessId: text, fiscalYearId: text, format: z.enum(["PDF", "EXCEL"]) });

export const deleteAccountSchema = z.object({ password: text });

const syncMutationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("CREATE"),
    fiscalYearId: text,
    operationId: text,
    mutationId,
    operation: operationInputSchema,
  }),
  z.object({ kind: z.literal("UPDATE"), operationId: text, mutationId, operation: operationInputSchema }),
  z.object({ kind: z.literal("CANCEL"), operationId: text, mutationId, reason: optionalText }),
]);

export const syncOperationsSchema = z.object({
  businessId: text,
  mutations: z.array(syncMutationSchema).min(1).max(100),
});

export const pullChangesSchema = z.object({
  businessId: text,
  cursor: z.string().optional(),
  limit: z.coerce.number().int().optional(),
});

export const adminLoginSchema = z.object({ email: text, password: text });
export const adminTotpSchema = z.object({ code: text });
export const adminPasswordSchema = z.object({ currentPassword: text, newPassword: text });
export const auditQuerySchema = z.object({
  limit: z.coerce.number().optional(),
  beforeId: z.coerce.number().int().positive().optional(),
});

export const paymentRequestSchema = z.object({
  businessId: text,
  operationId: text,
  requestId: text,
  payerPhone: text,
});
export const paymentStatusSchema = z.object({ businessId: text, operationId: text });

// ---- Back-office consultation (DECISIONS D54): query strings, strictly bounded.
const pageFields = {
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
};
const searchText = z.string().trim().min(1).max(100).optional();
const uuid = z.string().uuid();
const entityId = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const FISCAL_YEAR_STATUS_VALUES = [
  "OPEN",
  "IN_PREPARATION",
  "BLOCKED",
  "READY",
  "GENERATED",
  "EXPORTED",
  "CLOSED",
] as const;
const OPERATION_TYPE_VALUES = ["SALE", "PURCHASE", "EXPENSE"] as const;

export const adminUsersQuerySchema = z.object({
  ...pageFields,
  search: searchText,
  status: z.enum(["ACTIVE", "LOCKED", "SUSPENDED"]).optional(),
  preset: z.enum(["locked", "suspended", "signup_7d"]).optional(),
  sort: z.enum(["createdAt", "businesses"]).optional(),
});
export const adminBusinessesQuerySchema = z.object({
  ...pageFields,
  search: searchText,
  regime: z.enum(["LIBERATORY_TAX", "SIMPLIFIED", "REAL"]).optional(),
  ownerId: uuid.optional(),
});
export const adminFiscalYearsQuerySchema = z.object({
  ...pageFields,
  search: searchText,
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  status: z.enum(FISCAL_YEAR_STATUS_VALUES).optional(),
});
export const adminOperationsQuerySchema = z.object({
  ...pageFields,
  ownerId: uuid.optional(),
  businessId: entityId.optional(),
  fiscalYearId: entityId.optional(),
  type: z.enum(OPERATION_TYPE_VALUES).optional(),
  paymentMethod: z.enum(["CASH", "MTN_MOMO", "ORANGE_MONEY"]).optional(),
  status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
  receipt: z.enum(["with", "without"]).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export const adminAlertsQuerySchema = z.object({
  ...pageFields,
  severity: z.enum(["BLOCKING", "WARNING"]).optional(),
  includeResolved: z.enum(["true", "false"]).optional(),
});
export const adminPaymentsQuerySchema = z.object({
  ...pageFields,
  status: z.enum(["PENDING", "SUCCESSFUL", "FAILED"]).optional(),
});
export const adminSearchQuerySchema = z.object({ q: z.string().max(100) });
export const adminUserParamsSchema = z.object({ userId: uuid });
export const adminIdParamsSchema = z.object({ adminId: uuid });
const adminRole = z.enum(["super_admin", "support", "fiscaliste"]);
/** New administrator: the password is set by the creator and passed on outside the application. */
export const adminCreateSchema = z
  .object({
    email: z.string().trim().max(254),
    displayName: z.string().trim().min(1).max(100),
    role: adminRole,
    password: z.string().max(128),
  })
  .strict();
export const adminUpdateSchema = z
  .object({ role: adminRole.optional(), displayName: z.string().trim().min(1).max(100).optional() })
  .strict()
  .refine((value) => value.role !== undefined || value.displayName !== undefined, { message: "Nothing to change" });
export const adminResetPasswordSchema = z.object({ password: z.string().max(128) }).strict();
export const adminBusinessParamsSchema = z.object({ ownerId: uuid, businessId: entityId });
export const adminOperationParamsSchema = z.object({ ownerId: uuid, businessId: entityId, operationId: entityId });

/** Reason of a back-office action on an account: required, kept in the audit log. */
export const adminAccountActionSchema = z.object({ reason: z.string().trim().min(3).max(300) }).strict();
