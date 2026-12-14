import {
  allCategories,
  archiveCustomCategory,
  assertCategoryFor,
  assignableCategories,
  createCustomCategory,
  CustomCategory,
  renameCustomCategory,
  SYSTEM_CATEGORIES,
} from "../../../src/domain/operations/category";
import { expectDomainError } from "../../support/assertions";
import { BUSINESS_ID, NOW } from "../../support/factories";

const customCategory = (overrides: Partial<Parameters<typeof createCustomCategory>[0]> = {}): CustomCategory =>
  createCustomCategory({
    id: "c1",
    businessId: BUSINESS_ID,
    label: "Sacs d'emballage",
    type: "PURCHASE",
    accountCode: "608",
    existing: SYSTEM_CATEGORIES,
    now: NOW,
    ...overrides,
  });

describe("system categories", () => {
  it("has unique codes and covers the three operation types", () => {
    const codes = SYSTEM_CATEGORIES.map((category) => category.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const type of ["SALE", "PURCHASE", "EXPENSE"] as const) {
      expect(SYSTEM_CATEGORIES.some((category) => category.type === type)).toBe(true);
    }
  });

  it("uses SYSCOHADA classes: 70x for sales, 60x for purchases, other 6x for expenses", () => {
    for (const category of SYSTEM_CATEGORIES) {
      if (category.type === "SALE") expect(category.code).toMatch(/^70/);
      if (category.type === "PURCHASE") expect(category.code).toMatch(/^60[1248]$/);
      if (category.type === "EXPENSE") expect(category.code).toMatch(/^6/);
      expect(category.accountCode).toBe(category.code);
      expect(category.custom).toBe(false);
    }
  });
});

describe("custom categories", () => {
  it("creates a category attached to a SYSCOHADA account of the same type", () => {
    const category = customCategory();
    expect(category).toMatchObject({
      code: "custom-c1",
      type: "PURCHASE",
      accountCode: "608",
      custom: true,
      archived: false,
    });
  });

  it("refuses an account of another type or an unknown account", () => {
    expectDomainError(() => customCategory({ accountCode: "701" }), "INVALID_ACCOUNT_CODE");
    expectDomainError(() => customCategory({ accountCode: "999" }), "INVALID_ACCOUNT_CODE");
  });

  it("refuses a name already used by a category of the same type, ignoring accents and case", () => {
    expectDomainError(() => customCategory({ label: "ACHATS DE MARCHANDISES" }), "CATEGORY_ALREADY_EXISTS");
    expectDomainError(() => customCategory({ label: "  " }), "REQUIRED_FIELD");
  });

  it("allows the same name under another type", () => {
    const category = customCategory({ label: "Transports", type: "PURCHASE", accountCode: "601" });
    expect(category.label).toBe("Transports");
  });

  it("renames and archives without changing the code", () => {
    const category = customCategory();
    const renamed = renameCustomCategory(category, "Emballages", SYSTEM_CATEGORIES, NOW + 1);
    expect(renamed).toMatchObject({ code: category.code, label: "Emballages", modifiedAt: NOW + 1 });
    expect(renameCustomCategory(category, "Sacs d'emballage", [category], NOW + 1).label).toBe("Sacs d'emballage");

    const archived = archiveCustomCategory(category, NOW + 2);
    expect(archived.archived).toBe(true);
    expect(archived.code).toBe(category.code);
  });

  it("excludes archived categories from assignment but keeps them for reporting", () => {
    const active = customCategory();
    const archived = archiveCustomCategory(customCategory({ id: "c2", label: "Autre" }), NOW);

    const assignable = assignableCategories([active, archived]).map((category) => category.code);
    expect(assignable).toContain(active.code);
    expect(assignable).not.toContain(archived.code);

    expect(allCategories([active, archived]).map((category) => category.code)).toContain(archived.code);
  });
});

describe("assertCategoryFor", () => {
  it("returns the category when it exists and fits the operation type", () => {
    expect(assertCategoryFor("EXPENSE", "605", SYSTEM_CATEGORIES).label).toContain("Eau");
  });

  it("refuses unknown categories and mismatched types", () => {
    expectDomainError(() => assertCategoryFor("EXPENSE", "nope", SYSTEM_CATEGORIES), "INVALID_CATEGORY");
    expectDomainError(() => assertCategoryFor("EXPENSE", "701", SYSTEM_CATEGORIES), "CATEGORY_TYPE_MISMATCH");
  });
});
