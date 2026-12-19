/** BLOCKING alerts (red) prevent the DSF from being generated; WARNING alerts (orange) do not. */
export type AlertSeverity = "BLOCKING" | "WARNING";

export type AlertCode = "MISSING_TAXPAYER_NUMBER" | "MISSING_CATEGORY" | "MISSING_RECEIPT" | "PAYMENT_GAP";

/** A problem found by one run of the checks. */
export interface Finding {
  /** Stable identity of the problem: the same problem found twice has the same key. */
  readonly key: string;
  readonly code: AlertCode;
  readonly severity: AlertSeverity;
  /** French sentence shown to the person. */
  readonly message: string;
  /** Operation to open to fix it, or null when the problem is about the business itself. */
  readonly operationId: string | null;
}

/** A finding kept on record for a fiscal year. */
export interface Alert extends Finding {
  readonly id: string;
  readonly fiscalYearId: string;
  readonly resolved: boolean;
  readonly createdAt: number;
  readonly resolvedAt: number | null;
}

export const alertId = (fiscalYearId: string, key: string): string => `${fiscalYearId}__${key}`;

export const isOpenBlocking = (alert: Alert): boolean => !alert.resolved && alert.severity === "BLOCKING";

export const countOpenBlocking = (alerts: readonly Alert[]): number => alerts.filter(isOpenBlocking).length;

export const openAlerts = (alerts: readonly Alert[]): Alert[] => alerts.filter((alert) => !alert.resolved);
