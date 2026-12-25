/** What an administrator sees of an entrepreneur's account. Suspension outranks the temporary lock. */
export type AccountStatus = "ACTIVE" | "LOCKED" | "SUSPENDED";

export function accountStatus(input: {
  suspendedAt: number | null;
  lockedUntil: number | null;
  now: number;
}): AccountStatus {
  if (input.suspendedAt !== null) return "SUSPENDED";
  if (input.lockedUntil !== null && input.lockedUntil > input.now) return "LOCKED";
  return "ACTIVE";
}
