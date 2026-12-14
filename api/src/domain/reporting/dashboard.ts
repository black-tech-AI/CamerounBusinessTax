import { CalendarDate, listMonthKeys, monthKey } from "../shared/calendar-date";
import { FiscalYear, FiscalYearStatus } from "../business/fiscal-year";
import { Category, findCategory } from "../operations/category";
import { Operation } from "../operations/operation";
import { PAYMENT_METHODS, PaymentMethod } from "../operations/payment-method";

export const UNCATEGORIZED_LABEL = "Sans catégorie";

export interface MonthlyFigures {
  month: string; // YYYY-MM
  revenue: number;
  purchases: number;
  expenses: number;
  result: number;
}

export interface PaymentMethodFigures {
  paymentMethod: PaymentMethod;
  inflow: number;
  outflow: number;
  net: number;
}

export interface SpendingByCategory {
  categoryCode: string | null;
  label: string;
  amount: number;
}

export interface Dashboard {
  fiscalYearId: string;
  startDate: CalendarDate;
  endDate: CalendarDate;
  status: FiscalYearStatus;
  totals: { revenue: number; purchases: number; expenses: number; estimatedResult: number };
  /** Cash movements: what was collected from sales against what was paid out. */
  treasury: { inflow: number; outflow: number; net: number; byPaymentMethod: PaymentMethodFigures[] };
  monthly: MonthlyFigures[];
  spendingByCategory: SpendingByCategory[];
  counts: {
    sales: number;
    purchases: number;
    expenses: number;
    cancelled: number;
    /** Purchases and expenses still without a category. */
    uncategorized: number;
    /** Purchases and expenses without any receipt photo. */
    withoutReceipt: number;
  };
}

/**
 * Figures of a fiscal year. Cancelled operations stay on record but are left out of every total.
 * `categories` must include archived custom categories so every operation can be labelled.
 */
export function computeDashboard(input: {
  fiscalYear: FiscalYear;
  operations: readonly Operation[];
  categories: readonly Category[];
}): Dashboard {
  const { fiscalYear } = input;

  const monthly: Record<string, MonthlyFigures> = {};
  for (const month of listMonthKeys(fiscalYear.startDate, fiscalYear.endDate)) {
    monthly[month] = { month, revenue: 0, purchases: 0, expenses: 0, result: 0 };
  }

  const byMethod = Object.fromEntries(
    PAYMENT_METHODS.map((paymentMethod) => [paymentMethod, { paymentMethod, inflow: 0, outflow: 0, net: 0 }]),
  ) as Record<PaymentMethod, PaymentMethodFigures>;

  const spending = new Map<string | null, number>();
  const totals = { revenue: 0, purchases: 0, expenses: 0, estimatedResult: 0 };
  const counts = { sales: 0, purchases: 0, expenses: 0, cancelled: 0, uncategorized: 0, withoutReceipt: 0 };

  for (const operation of input.operations) {
    if (operation.status === "CANCELLED") {
      counts.cancelled += 1;
      continue;
    }

    const month = monthly[monthKey(operation.date)];
    const method = byMethod[operation.paymentMethod];

    if (operation.type === "SALE") {
      counts.sales += 1;
      totals.revenue += operation.amount;
      if (month) month.revenue += operation.amount;
      method.inflow += operation.amountReceived ?? operation.amount;
      continue;
    }

    if (operation.type === "PURCHASE") {
      counts.purchases += 1;
      totals.purchases += operation.amount;
      if (month) month.purchases += operation.amount;
    } else {
      counts.expenses += 1;
      totals.expenses += operation.amount;
      if (month) month.expenses += operation.amount;
    }
    method.outflow += operation.amount;
    spending.set(operation.categoryCode, (spending.get(operation.categoryCode) ?? 0) + operation.amount);
    if (operation.categoryCode === null) counts.uncategorized += 1;
    if (operation.receipts.length === 0) counts.withoutReceipt += 1;
  }

  totals.estimatedResult = totals.revenue - totals.purchases - totals.expenses;

  const monthlyRows = Object.values(monthly).map((row) => ({
    ...row,
    result: row.revenue - row.purchases - row.expenses,
  }));
  const methodRows = PAYMENT_METHODS.map((paymentMethod) => {
    const row = byMethod[paymentMethod];
    return { ...row, net: row.inflow - row.outflow };
  });
  const inflow = methodRows.reduce((sum, row) => sum + row.inflow, 0);
  const outflow = methodRows.reduce((sum, row) => sum + row.outflow, 0);

  const spendingByCategory = [...spending.entries()]
    .map(([categoryCode, amount]) => ({
      categoryCode,
      label:
        categoryCode === null
          ? UNCATEGORIZED_LABEL
          : (findCategory(input.categories, categoryCode)?.label ?? categoryCode),
      amount,
    }))
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label));

  return {
    fiscalYearId: fiscalYear.id,
    startDate: fiscalYear.startDate,
    endDate: fiscalYear.endDate,
    status: fiscalYear.status,
    totals,
    treasury: { inflow, outflow, net: inflow - outflow, byPaymentMethod: methodRows },
    monthly: monthlyRows,
    spendingByCategory,
    counts,
  };
}
