import { validationError } from "../shared/errors";

export const PAYMENT_METHODS = ["MTN_MOMO", "ORANGE_MONEY", "CASH"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  MTN_MOMO: "MTN MoMo",
  ORANGE_MONEY: "Orange Money",
  CASH: "Espèces",
};

export function assertPaymentMethod(value: unknown): PaymentMethod {
  if (!PAYMENT_METHODS.includes(value as PaymentMethod)) {
    throw validationError("INVALID_PAYMENT_METHOD", "Choisissez MTN MoMo, Orange Money ou Espèces", {
      field: "paymentMethod",
    });
  }
  return value as PaymentMethod;
}
