import { User } from "../../../domain/auth/user";
import { Business } from "../../../domain/business/business";
import { notFoundError } from "../../../domain/shared/errors";
import { UserRepository } from "../../ports/auth";
import { BusinessRepository } from "../../ports/business";

export interface Profile {
  user: User;
  businesses: Business[];
  /** Null when the account has several businesses and none is chosen yet. */
  activeBusinessId: string | null;
}

/** Shown after login: who the person is and which businesses they can pick from (UC15). */
export class GetProfile {
  constructor(private readonly deps: { users: UserRepository; businesses: BusinessRepository }) {}

  async execute(input: { userId: string }): Promise<Profile> {
    const user = await this.deps.users.find(input.userId);
    if (user === null) throw notFoundError("USER_NOT_FOUND", "Ce compte n'existe pas");

    const businesses = (await this.deps.businesses.list(input.userId)).sort(
      (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
    );
    // A selection that points to a business that no longer exists is ignored.
    const active = businesses.some((business) => business.id === user.activeBusinessId) ? user.activeBusinessId : null;

    return { user, businesses, activeBusinessId: active };
  }
}
