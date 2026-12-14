import {
  archiveCustomCategory,
  assignableCategories,
  Category,
  CategoryType,
  createCustomCategory,
  CustomCategory,
  renameCustomCategory,
  SYSTEM_CATEGORIES,
} from "../../../domain/operations/category";
import { notFoundError } from "../../../domain/shared/errors";
import { BusinessRepository } from "../../ports/business";
import { CategoryRepository } from "../../ports/operations";
import { Clock, IdGenerator } from "../../ports/system";
import { requireBusiness } from "../business/business-access";

interface CategoryDeps {
  businesses: BusinessRepository;
  categories: CategoryRepository;
}

async function requireCustomCategory(
  deps: CategoryDeps,
  ownerId: string,
  businessId: string,
  code: string,
): Promise<CustomCategory> {
  await requireBusiness(deps.businesses, ownerId, businessId);
  const category = await deps.categories.find(ownerId, businessId, code);
  if (category === null) {
    throw notFoundError("CATEGORY_NOT_FOUND", "Cette catégorie n'existe pas", { field: "categoryCode" });
  }
  return category;
}

/** UC9: the standard SYSCOHADA categories plus the business's own ones. */
export class ListCategories {
  constructor(private readonly deps: CategoryDeps) {}

  async execute(input: { ownerId: string; businessId: string }): Promise<{
    system: readonly Category[];
    custom: CustomCategory[];
  }> {
    await requireBusiness(this.deps.businesses, input.ownerId, input.businessId);
    const custom = await this.deps.categories.listCustom(input.ownerId, input.businessId);
    return { system: SYSTEM_CATEGORIES, custom: custom.sort((a, b) => a.label.localeCompare(b.label, "fr")) };
  }
}

/** UC9: adds a personal category, attached to a SYSCOHADA account of the same type. */
export class CreateCategory {
  constructor(private readonly deps: CategoryDeps & { ids: IdGenerator; clock: Clock }) {}

  async execute(input: {
    ownerId: string;
    businessId: string;
    label: string;
    type: CategoryType;
    accountCode: string;
  }): Promise<CustomCategory> {
    const { ownerId, businessId } = input;
    await requireBusiness(this.deps.businesses, ownerId, businessId);

    const customs = await this.deps.categories.listCustom(ownerId, businessId);
    const category = createCustomCategory({
      id: this.deps.ids.next(),
      businessId,
      label: input.label,
      type: input.type,
      accountCode: input.accountCode,
      existing: assignableCategories(customs),
      now: this.deps.clock.now(),
    });
    await this.deps.categories.save(ownerId, category);
    return category;
  }
}

export class RenameCategory {
  constructor(private readonly deps: CategoryDeps & { clock: Clock }) {}

  async execute(input: { ownerId: string; businessId: string; categoryCode: string; label: string }) {
    const { ownerId, businessId } = input;
    const current = await requireCustomCategory(this.deps, ownerId, businessId, input.categoryCode);
    const customs = await this.deps.categories.listCustom(ownerId, businessId);
    const renamed = renameCustomCategory(current, input.label, assignableCategories(customs), this.deps.clock.now());
    await this.deps.categories.save(ownerId, renamed);
    return renamed;
  }
}

/** An archived category can no longer be picked, but operations that use it keep it. */
export class ArchiveCategory {
  constructor(private readonly deps: CategoryDeps & { clock: Clock }) {}

  async execute(input: { ownerId: string; businessId: string; categoryCode: string }) {
    const { ownerId, businessId } = input;
    const current = await requireCustomCategory(this.deps, ownerId, businessId, input.categoryCode);
    if (current.archived) return current;
    const archived = archiveCustomCategory(current, this.deps.clock.now());
    await this.deps.categories.save(ownerId, archived);
    return archived;
  }
}
