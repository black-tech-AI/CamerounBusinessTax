import { unauthenticatedError } from "../../../domain/shared/errors";
import { IdentityProvider, Session } from "../../ports/auth";

/** Renews an expired access token from the refresh token kept on the phone. */
export class RefreshSession {
  constructor(private readonly deps: { identity: IdentityProvider }) {}

  async execute(input: { refreshToken: string }): Promise<Session> {
    const session =
      typeof input.refreshToken === "string" && input.refreshToken.length > 0
        ? await this.deps.identity.refresh(input.refreshToken)
        : null;
    if (session === null) throw unauthenticatedError("SESSION_EXPIRED", "Votre session a expiré, reconnectez-vous");
    return session;
  }
}
