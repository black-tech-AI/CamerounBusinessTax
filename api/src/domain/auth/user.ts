export interface User {
  readonly id: string;
  /** E.164 phone number, e.g. `+237650000000`. */
  readonly phone: string;
  readonly createdAt: number;
  /** Business the person is currently working on, or null before one is chosen. */
  readonly activeBusinessId: string | null;
}

export const createUser = (params: { id: string; phone: string; now: number }): User => ({
  id: params.id,
  phone: params.phone,
  createdAt: params.now,
  activeBusinessId: null,
});

export const withActiveBusiness = (user: User, businessId: string): User => ({
  ...user,
  activeBusinessId: businessId,
});
