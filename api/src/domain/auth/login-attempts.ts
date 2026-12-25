export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

export interface LoginAttemptState {
  readonly failedAttempts: number;
  /** Timestamp (ms) until which login is refused, or null when not locked. */
  readonly lockedUntil: number | null;
}

export const INITIAL_LOGIN_ATTEMPTS: LoginAttemptState = { failedAttempts: 0, lockedUntil: null };

export const isLocked = (state: LoginAttemptState, now: number): boolean =>
  state.lockedUntil !== null && now < state.lockedUntil;

export const remainingLockMs = (state: LoginAttemptState, now: number): number =>
  state.lockedUntil === null ? 0 : Math.max(0, state.lockedUntil - now);

/**
 * Records a wrong password. The fifth consecutive failure locks the account for 15 minutes.
 * Once a lock has expired, counting starts again from zero.
 */
export function recordFailedAttempt(state: LoginAttemptState, now: number): LoginAttemptState {
  if (isLocked(state, now)) return state;

  const lockExpired = state.lockedUntil !== null;
  const failedAttempts = (lockExpired ? 0 : state.failedAttempts) + 1;

  return failedAttempts >= MAX_FAILED_ATTEMPTS
    ? { failedAttempts, lockedUntil: now + LOCK_DURATION_MS }
    : { failedAttempts, lockedUntil: null };
}

export const recordSuccessfulLogin = (): LoginAttemptState => INITIAL_LOGIN_ATTEMPTS;

/** A lock set by an administrator lasts a day: long enough to matter, short enough not to be forgotten. */
export const MANUAL_LOCK_MS = 24 * 60 * 60 * 1000;

/** Immediate lock decided by an administrator. The failure count is kept as it was. */
export const lockManually = (state: LoginAttemptState, now: number): LoginAttemptState => ({
  failedAttempts: state.failedAttempts,
  lockedUntil: now + MANUAL_LOCK_MS,
});

/** Lifts a lock and clears the failure count. */
export const unlockAttempts = (): LoginAttemptState => INITIAL_LOGIN_ATTEMPTS;
