import { withActiveBusiness } from "../../../domain/auth/user";
import { notFoundError } from "../../../domain/shared/errors";
import { UserRepository } from "../../ports/auth";
import { BusinessRepository } from "../../ports/business";
import { requireBusiness } from "./business-access";

/** UC15: chooses the business the whole app works on. */
export class SelectBusiness {
  constructor(private readonly deps: { users: UserRepository; businesses: BusinessRepository }) {}

  async execute(input: { ownerId: string; businessId: string }): Promise<{ activeBusinessId: string }> {
    const { users, businesses } = this.deps;
    await requireBusiness(businesses, input.ownerId, input.businessId);

    const user = await users.find(input.ownerId);
    if (user === null) throw notFoundError("USER_NOT_FOUND", "Ce compte n'existe pas");

    if (user.activeBusinessId !== input.businessId) {
      await users.save(withActiveBusiness(user, input.businessId));
    }
    return { activeBusinessId: input.businessId };
  }
}
