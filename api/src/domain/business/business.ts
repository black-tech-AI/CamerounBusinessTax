import { validationError } from "../shared/errors";
import { normalizeText, optionalText, requiredText } from "../shared/text";

/** Tax regimes of a Cameroonian business. The thresholds are not modelled: the person picks one. */
export const TAX_REGIMES = ["LIBERATORY_TAX", "SIMPLIFIED", "REAL"] as const;
export type TaxRegime = (typeof TAX_REGIMES)[number];

export const TAX_REGIME_LABELS: Record<TaxRegime, string> = {
  LIBERATORY_TAX: "Impôt libératoire",
  SIMPLIFIED: "Régime simplifié",
  REAL: "Régime du réel",
};

export interface Business {
  readonly id: string;
  readonly ownerId: string;
  readonly name: string;
  readonly activityType: string;
  /** Numéro d'identifiant unique du contribuable; may be filled in later. */
  readonly taxpayerNumber: string | null;
  readonly regime: TaxRegime | null;
  readonly createdAt: number;
  readonly modifiedAt: number;
}

export interface BusinessInput {
  name: string;
  activityType: string;
  taxpayerNumber?: string | null;
  regime?: string | null;
}

/** Name comparison key: two names that normalize to the same text are the same business. */
export const businessNameKey = (name: string): string => normalizeText(name);

export function normalizeTaxpayerNumber(raw: string): string {
  const value = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8,20}$/.test(value)) {
    throw validationError("INVALID_TAXPAYER_NUMBER", "Le numéro de contribuable ne semble pas correct", {
      field: "taxpayerNumber",
    });
  }
  return value;
}

function parseTaxpayerNumber(value: unknown): string | null {
  const text = optionalText(value, "taxpayerNumber", 40);
  return text === null ? null : normalizeTaxpayerNumber(text);
}

function parseRegime(value: unknown): TaxRegime | null {
  if (value === undefined || value === null) return null;
  if (!TAX_REGIMES.includes(value as TaxRegime)) {
    throw validationError("INVALID_REGIME", "Ce régime fiscal n'est pas reconnu", { field: "regime" });
  }
  return value as TaxRegime;
}

export function createBusiness(params: { id: string; ownerId: string; input: BusinessInput; now: number }): Business {
  const { input } = params;
  return {
    id: params.id,
    ownerId: params.ownerId,
    name: requiredText(input.name, "name", 100),
    activityType: requiredText(input.activityType, "activityType", 100),
    taxpayerNumber: parseTaxpayerNumber(input.taxpayerNumber),
    regime: parseRegime(input.regime),
    createdAt: params.now,
    modifiedAt: params.now,
  };
}

/** Only the fields present in `patch` change; `null` clears the taxpayer number or the regime. */
export function updateBusiness(business: Business, patch: Partial<BusinessInput>, now: number): Business {
  return {
    ...business,
    name: patch.name === undefined ? business.name : requiredText(patch.name, "name", 100),
    activityType:
      patch.activityType === undefined ? business.activityType : requiredText(patch.activityType, "activityType", 100),
    taxpayerNumber:
      patch.taxpayerNumber === undefined ? business.taxpayerNumber : parseTaxpayerNumber(patch.taxpayerNumber),
    regime: patch.regime === undefined ? business.regime : parseRegime(patch.regime),
    modifiedAt: now,
  };
}
