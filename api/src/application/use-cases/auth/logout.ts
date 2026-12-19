import { IdentityProvider } from "../../ports/auth";

/** Ends every session of the user, on every device. */
export class Logout {
  constructor(private readonly deps: { identity: IdentityProvider }) {}

  async execute(input: { userId: string }): Promise<void> {
    await this.deps.identity.revokeSessions(input.userId);
  }
}
