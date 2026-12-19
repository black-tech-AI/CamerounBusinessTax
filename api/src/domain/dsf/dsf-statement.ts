import { Business, TAX_REGIME_LABELS } from "../business/business";
import { FiscalYear } from "../business/fiscal-year";
import { Alert, AlertCode, countOpenBlocking, openAlerts } from "../checks/alert";
import { CalendarDate } from "../shared/calendar-date";
import { preconditionError } from "../shared/errors";
import { Category, DEFAULT_SALE_CATEGORY_CODE, findCategory, SYSTEM_CATEGORIES } from "../operations/category";
import { Operation } from "../operations/operation";
import { computeDashboard, MonthlyFigures, PaymentMethodFigures } from "../reporting/dashboard";

export const DSF_DISCLAIMER = "Document préparatoire, non transmis à l'administration";

export interface DsfLine {
  accountCode: string;
  label: string;
  amount: number;
}

export interface DsfStatement {
  /** Printed on every page of every exported file. */
  mention: string;
  generatedAt: number;
  identification: {
    businessName: string;
    taxpayerNumber: string | null;
    activityType: string;
    regime: string | null;
    startDate: CalendarDate;
    endDate: CalendarDate;
  };
  /** Simplified income statement, grouped by SYSCOHADA account. */
  incomeStatement: {
    revenue: DsfLine[];
    totalRevenue: number;
    purchases: DsfLine[];
    totalPurchases: number;
    expenses: DsfLine[];
    totalExpenses: number;
    result: number;
    resultType: "PROFIT" | "LOSS" | "BREAK_EVEN";
  };
  treasury: { inflow: number; outflow: number; net: number; byPaymentMethod: PaymentMethodFigures[] };
  monthly: MonthlyFigures[];
  supportingDocuments: { operations: number; withReceipt: number; withoutReceipt: number };
  /** Warnings still open when the document was generated. */
  openWarnings: { code: AlertCode; message: string }[];
}

const accountLabel = (accountCode: string): string =>
  SYSTEM_CATEGORIES.find((category) => category.code === accountCode)?.label ?? accountCode;

function groupByAccount(operations: readonly Operation[], categories: readonly Category[]): DsfLine[] {
  const totals = new Map<string, number>();

  for (const operation of operations) {
    const code = operation.categoryCode ?? (operation.type === "SALE" ? DEFAULT_SALE_CATEGORY_CODE : null);
    if (code === null) {
      throw preconditionError(
        "UNCATEGORIZED_OPERATIONS",
        "Des opérations n'ont pas de catégorie : la DSF ne peut pas être générée",
      );
    }
    const category = findCategory(categories, code);
    if (!category) {
      throw preconditionError("UNKNOWN_CATEGORY", "Une opération utilise une catégorie inconnue", { code });
    }
    totals.set(category.accountCode, (totals.get(category.accountCode) ?? 0) + operation.amount);
  }

  return [...totals.entries()]
    .map(([accountCode, amount]) => ({ accountCode, label: accountLabel(accountCode), amount }))
    .sort((a, b) => a.accountCode.localeCompare(b.accountCode));
}

const sum = (lines: readonly DsfLine[]): number => lines.reduce((total, line) => total + line.amount, 0);

/**
 * Builds the content of the preparatory DSF. It refuses to build while a blocking alert is open,
 * so a wrong document can never be produced silently.
 */
export function buildDsfStatement(params: {
  business: Business;
  fiscalYear: FiscalYear;
  operations: readonly Operation[];
  /** Every category, archived custom ones included. */
  categories: readonly Category[];
  alerts: readonly Alert[];
  generatedAt: number;
}): DsfStatement {
  if (countOpenBlocking(params.alerts) > 0) {
    throw preconditionError("BLOCKING_ALERTS_OPEN", "Corrigez les alertes bloquantes pour continuer");
  }

  const active = params.operations.filter((operation) => operation.status === "ACTIVE");
  const dashboard = computeDashboard({
    fiscalYear: params.fiscalYear,
    operations: params.operations,
    categories: params.categories,
  });

  const revenue = groupByAccount(
    active.filter((operation) => operation.type === "SALE"),
    params.categories,
  );
  const purchases = groupByAccount(
    active.filter((operation) => operation.type === "PURCHASE"),
    params.categories,
  );
  const expenses = groupByAccount(
    active.filter((operation) => operation.type === "EXPENSE"),
    params.categories,
  );
  const totalRevenue = sum(revenue);
  const totalPurchases = sum(purchases);
  const totalExpenses = sum(expenses);
  const result = totalRevenue - totalPurchases - totalExpenses;

  const costs = active.filter((operation) => operation.type !== "SALE");
  const withReceipt = costs.filter((operation) => operation.receipts.length > 0).length;

  return {
    mention: DSF_DISCLAIMER,
    generatedAt: params.generatedAt,
    identification: {
      businessName: params.business.name,
      taxpayerNumber: params.business.taxpayerNumber,
      activityType: params.business.activityType,
      regime: params.business.regime === null ? null : TAX_REGIME_LABELS[params.business.regime],
      startDate: params.fiscalYear.startDate,
      endDate: params.fiscalYear.endDate,
    },
    incomeStatement: {
      revenue,
      totalRevenue,
      purchases,
      totalPurchases,
      expenses,
      totalExpenses,
      result,
      resultType: result > 0 ? "PROFIT" : result < 0 ? "LOSS" : "BREAK_EVEN",
    },
    treasury: dashboard.treasury,
    monthly: dashboard.monthly,
    supportingDocuments: {
      operations: costs.length,
      withReceipt,
      withoutReceipt: costs.length - withReceipt,
    },
    openWarnings: openAlerts(params.alerts).map(({ code, message }) => ({ code, message })),
  };
}
