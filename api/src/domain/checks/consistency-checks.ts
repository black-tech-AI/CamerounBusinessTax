import { Business } from "../business/business";
import { Operation } from "../operations/operation";
import { Alert, alertId, AlertCode, AlertSeverity, Finding } from "./alert";

const finding = (code: AlertCode, severity: AlertSeverity, message: string, operationId: string | null): Finding => ({
  key: `${code}__${operationId ?? "business"}`,
  code,
  severity,
  message,
  operationId,
});

const describe = (operation: Operation): string => {
  switch (operation.type) {
    case "SALE":
      return `La vente « ${operation.product} »`;
    case "PURCHASE":
      return `L'achat « ${operation.supplier} »`;
    case "EXPENSE":
      return `La dépense « ${operation.label} »`;
  }
};

/**
 * Rules applied to a fiscal year (cancelled operations are ignored):
 *  - BLOCKING: taxpayer number missing; purchase or expense without category.
 *  - WARNING: purchase or expense without receipt; sale whose collected amount differs from its total.
 */
export function runConsistencyChecks(input: { business: Business; operations: readonly Operation[] }): Finding[] {
  const findings: Finding[] = [];

  if (input.business.taxpayerNumber === null) {
    findings.push(
      finding(
        "MISSING_TAXPAYER_NUMBER",
        "BLOCKING",
        "Le numéro de contribuable de l'entreprise n'est pas renseigné",
        null,
      ),
    );
  }

  for (const operation of input.operations) {
    if (operation.status !== "ACTIVE") continue;

    if (operation.type === "SALE") {
      if (operation.amountReceived !== null && operation.amountReceived !== operation.amount) {
        const gap = operation.amount - operation.amountReceived;
        findings.push(
          finding(
            "PAYMENT_GAP",
            "WARNING",
            `${describe(operation)} a un écart de ${gap} FCFA entre le total et le montant encaissé`,
            operation.id,
          ),
        );
      }
      continue;
    }

    if (operation.categoryCode === null) {
      findings.push(
        finding("MISSING_CATEGORY", "BLOCKING", `${describe(operation)} n'a pas de catégorie`, operation.id),
      );
    }
    if (operation.receipts.length === 0) {
      findings.push(
        finding("MISSING_RECEIPT", "WARNING", `${describe(operation)} n'a pas de justificatif`, operation.id),
      );
    }
  }

  const rank = (severity: AlertSeverity) => (severity === "BLOCKING" ? 0 : 1);
  return findings.sort(
    (a, b) => rank(a.severity) - rank(b.severity) || a.code.localeCompare(b.code) || a.key.localeCompare(b.key),
  );
}

/**
 * Merges a fresh run into the alerts already on record:
 * problems still present stay open (keeping their creation date), new ones are added,
 * and problems that disappeared are marked resolved rather than deleted.
 */
export function reconcileAlerts(params: {
  fiscalYearId: string;
  existing: readonly Alert[];
  findings: readonly Finding[];
  now: number;
}): Alert[] {
  const previousById = new Map(params.existing.map((alert) => [alert.id, alert]));
  const current = new Set<string>();
  const merged: Alert[] = [];

  for (const item of params.findings) {
    const id = alertId(params.fiscalYearId, item.key);
    current.add(id);
    merged.push({
      ...item,
      id,
      fiscalYearId: params.fiscalYearId,
      resolved: false,
      createdAt: previousById.get(id)?.createdAt ?? params.now,
      resolvedAt: null,
    });
  }

  for (const previous of params.existing) {
    if (current.has(previous.id)) continue;
    merged.push(previous.resolved ? previous : { ...previous, resolved: true, resolvedAt: params.now });
  }

  return merged;
}
