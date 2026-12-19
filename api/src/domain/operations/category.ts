import { conflictError, preconditionError, validationError } from "../shared/errors";
import { normalizeText, requiredText } from "../shared/text";

export type CategoryType = "SALE" | "PURCHASE" | "EXPENSE";

export interface Category {
  /** Identifier stored on operations. For system categories it is the SYSCOHADA account number. */
  readonly code: string;
  readonly label: string;
  readonly type: CategoryType;
  /** SYSCOHADA account used to aggregate the DSF. */
  readonly accountCode: string;
  readonly custom: boolean;
}

const system = (code: string, label: string, type: CategoryType): Category => ({
  code,
  label,
  type,
  accountCode: code,
  custom: false,
});

/**
 * Simplified SYSCOHADA (revised) chart for small businesses.
 * To be validated by an accountant before any official use.
 */
export const SYSTEM_CATEGORIES: readonly Category[] = [
  system("701", "Ventes de marchandises", "SALE"),
  system("702", "Ventes de produits finis", "SALE"),
  system("705", "Travaux facturés", "SALE"),
  system("706", "Services vendus", "SALE"),
  system("707", "Produits accessoires", "SALE"),

  system("601", "Achats de marchandises", "PURCHASE"),
  system("602", "Achats de matières premières et fournitures liées", "PURCHASE"),
  system("604", "Achats stockés de matières et fournitures consommables", "PURCHASE"),
  system("608", "Achats d'emballages", "PURCHASE"),

  system("605", "Eau, électricité, carburant et autres achats", "EXPENSE"),
  system("61", "Transports", "EXPENSE"),
  system("621", "Sous-traitance générale", "EXPENSE"),
  system("622", "Locations et charges locatives", "EXPENSE"),
  system("624", "Entretien, réparations et maintenance", "EXPENSE"),
  system("625", "Primes d'assurance", "EXPENSE"),
  system("627", "Publicité et relations publiques", "EXPENSE"),
  system("628", "Frais de télécommunications", "EXPENSE"),
  system("631", "Frais bancaires", "EXPENSE"),
  system("632", "Honoraires et rémunérations d'intermédiaires", "EXPENSE"),
  system("638", "Autres charges externes", "EXPENSE"),
  system("64", "Impôts et taxes", "EXPENSE"),
  system("66", "Charges de personnel", "EXPENSE"),
  system("67", "Frais financiers", "EXPENSE"),
  system("65", "Autres charges", "EXPENSE"),
];

export const DEFAULT_SALE_CATEGORY_CODE = "701";

export interface CustomCategory extends Category {
  readonly custom: true;
  readonly businessId: string;
  readonly archived: boolean;
  readonly createdAt: number;
  readonly modifiedAt: number;
}

export const findCategory = (categories: readonly Category[], code: string): Category | undefined =>
  categories.find((category) => category.code === code);

/** System categories plus the custom ones still in use; archived ones are excluded. */
export const assignableCategories = (customs: readonly CustomCategory[]): Category[] => [
  ...SYSTEM_CATEGORIES,
  ...customs.filter((category) => !category.archived),
];

/** Every category, archived or not: needed to report on operations that already use them. */
export const allCategories = (customs: readonly CustomCategory[]): Category[] => [...SYSTEM_CATEGORIES, ...customs];

function assertLabelAvailable(label: string, type: CategoryType, existing: readonly Category[], ownCode?: string) {
  const key = normalizeText(label);
  const clash = existing.some(
    (category) => category.type === type && category.code !== ownCode && normalizeText(category.label) === key,
  );
  if (clash) {
    throw conflictError("CATEGORY_ALREADY_EXISTS", "Une catégorie porte déjà ce nom", { field: "label" });
  }
}

/** A custom category is a personal name attached to a SYSCOHADA account of the same type. */
export function createCustomCategory(params: {
  id: string;
  businessId: string;
  label: string;
  type: CategoryType;
  accountCode: string;
  existing: readonly Category[];
  now: number;
}): CustomCategory {
  const label = requiredText(params.label, "label", 60);
  const account = SYSTEM_CATEGORIES.find((category) => category.code === params.accountCode);
  if (!account || account.type !== params.type) {
    throw validationError("INVALID_ACCOUNT_CODE", "Ce compte comptable ne correspond pas à ce type de catégorie", {
      field: "accountCode",
    });
  }
  assertLabelAvailable(label, params.type, params.existing);
  return {
    code: `custom-${params.id}`,
    label,
    type: params.type,
    accountCode: account.code,
    custom: true,
    businessId: params.businessId,
    archived: false,
    createdAt: params.now,
    modifiedAt: params.now,
  };
}

export function renameCustomCategory(
  category: CustomCategory,
  label: string,
  existing: readonly Category[],
  now: number,
): CustomCategory {
  const next = requiredText(label, "label", 60);
  assertLabelAvailable(next, category.type, existing, category.code);
  return { ...category, label: next, modifiedAt: now };
}

export function archiveCustomCategory(category: CustomCategory, now: number): CustomCategory {
  return { ...category, archived: true, modifiedAt: now };
}

/** Resolves the category of an operation, checking that it exists and fits the operation type. */
export function assertCategoryFor(type: CategoryType, code: string, categories: readonly Category[]): Category {
  const category = findCategory(categories, code);
  if (!category) {
    throw validationError("INVALID_CATEGORY", "Cette catégorie n'existe pas", { field: "categoryCode" });
  }
  if (category.type !== type) {
    throw preconditionError("CATEGORY_TYPE_MISMATCH", "Cette catégorie ne convient pas à ce type d'opération", {
      field: "categoryCode",
    });
  }
  return category;
}
