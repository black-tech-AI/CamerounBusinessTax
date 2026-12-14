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
