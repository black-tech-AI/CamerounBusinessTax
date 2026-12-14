import { Business, BusinessInput, updateBusiness } from "../../../domain/business/business";
import { BusinessRepository } from "../../ports/business";
import { Clock } from "../../ports/system";
import { assertNameAvailable, requireBusiness } from "./business-access";

/** UC15: edits a business. Only the fields given change; `null` clears the number or the regime. */
export class UpdateBusiness {
  constructor(private readonly deps: { businesses: BusinessRepository; clock: Clock }) {}

  async execute(input: { ownerId: string; businessId: string; patch: Partial<BusinessInput> }): Promise<Business> {
    const { businesses, clock } = this.deps;
    const current = await requireBusiness(businesses, input.ownerId, input.businessId);
    const updated = updateBusiness(current, input.patch, clock.now());

    if (updated.name !== current.name) {
      assertNameAvailable(await businesses.list(input.ownerId), updated.name, current.id);
    }

    await businesses.save(updated);
    return updated;
  }
}
