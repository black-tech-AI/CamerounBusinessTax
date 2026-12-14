import {
  INITIAL_LOGIN_ATTEMPTS,
  isLocked,
  LOCK_DURATION_MS,
  LoginAttemptState,
  MAX_FAILED_ATTEMPTS,
  recordFailedAttempt,
  recordSuccessfulLogin,
  remainingLockMs,
} from "../../../src/domain/auth/login-attempts";
import { assertValidPassword } from "../../../src/domain/auth/password-policy";
import { normalizePhoneNumber } from "../../../src/domain/auth/phone-number";
import { formatRecoveryCode, normalizeRecoveryCode } from "../../../src/domain/auth/recovery-code";
import { createUser, withActiveBusiness } from "../../../src/domain/auth/user";
import { expectDomainError } from "../../support/assertions";
import { NOW } from "../../support/factories";

describe("phone numbers", () => {
  it.each([
    "650123456",
    "6 50 12 34 56",
    "+237650123456",
    "+237 650-12-34-56",
    "237650123456",
    "00237650123456",
    "(+237) 650.12.34.56",
  ])("normalizes %s to E.164", (raw) => {
    expect(normalizePhoneNumber(raw)).toBe("+237650123456");
  });

  it.each(["12345", "550123456", "+33612345678", "abc", "", "65012345", "6501234567", "+237 2 22 12 34 56"])(
    "rejects %s",
    (raw) => {
      expectDomainError(() => normalizePhoneNumber(raw), "INVALID_PHONE");
    },
  );

  it("rejects values that are not strings", () => {
    expectDomainError(() => normalizePhoneNumber(undefined), "INVALID_PHONE");
    expectDomainError(() => normalizePhoneNumber(650123456), "INVALID_PHONE");
  });

  it("uses the message of the design book", () => {
    const error = expectDomainError(() => normalizePhoneNumber("1"), "INVALID_PHONE");
    expect(error.message).toBe("Ce numéro ne semble pas correct");
  });
});

describe("password policy", () => {
  it.each(["abcdef12", "Motdepasse1", "éééééé12", "a1".repeat(64)])("accepts %s", (password) => {
    expect(assertValidPassword(password)).toBe(password);
  });

  it.each(["abc12", "abcdefgh", "12345678", "", "a1".repeat(65), "        1a"[0]])("rejects %p", (password) => {
    expectDomainError(() => assertValidPassword(password), "WEAK_PASSWORD");
  });

  it("rejects values that are not strings", () => {
    expectDomainError(() => assertValidPassword(undefined), "WEAK_PASSWORD");
    expectDomainError(() => assertValidPassword(12345678), "WEAK_PASSWORD");
  });
});

describe("login attempts", () => {
  const failTimes = (state: LoginAttemptState, times: number, at: number) => {
    let current = state;
    for (let i = 0; i < times; i += 1) current = recordFailedAttempt(current, at);
    return current;
  };

  it("does not lock before the fifth consecutive failure", () => {
    const state = failTimes(INITIAL_LOGIN_ATTEMPTS, MAX_FAILED_ATTEMPTS - 1, NOW);
    expect(state.failedAttempts).toBe(4);
    expect(isLocked(state, NOW)).toBe(false);
  });

  it("locks for 15 minutes on the fifth failure", () => {
    const state = failTimes(INITIAL_LOGIN_ATTEMPTS, MAX_FAILED_ATTEMPTS, NOW);
    expect(state.lockedUntil).toBe(NOW + LOCK_DURATION_MS);
    expect(isLocked(state, NOW)).toBe(true);
    expect(isLocked(state, NOW + LOCK_DURATION_MS - 1)).toBe(true);
    expect(isLocked(state, NOW + LOCK_DURATION_MS)).toBe(false);
    expect(remainingLockMs(state, NOW + 60_000)).toBe(LOCK_DURATION_MS - 60_000);
  });

  it("does not extend a lock that is already running", () => {
    const locked = failTimes(INITIAL_LOGIN_ATTEMPTS, MAX_FAILED_ATTEMPTS, NOW);
    expect(recordFailedAttempt(locked, NOW + 1000)).toBe(locked);
  });

  it("starts counting again once the lock has expired", () => {
    const locked = failTimes(INITIAL_LOGIN_ATTEMPTS, MAX_FAILED_ATTEMPTS, NOW);
    const later = NOW + LOCK_DURATION_MS + 1;
    const next = recordFailedAttempt(locked, later);
    expect(next).toEqual({ failedAttempts: 1, lockedUntil: null });
  });

  it("forgets earlier failures after a successful login", () => {
    const state = failTimes(INITIAL_LOGIN_ATTEMPTS, 3, NOW);
    expect(state.failedAttempts).toBe(3);
    expect(recordSuccessfulLogin()).toEqual(INITIAL_LOGIN_ATTEMPTS);
  });

  it("reports no remaining time when not locked", () => {
    expect(remainingLockMs(INITIAL_LOGIN_ATTEMPTS, NOW)).toBe(0);
  });
});

describe("recovery code", () => {
  it("accepts the code as shown, in lower case, or with spaces", () => {
    expect(normalizeRecoveryCode("ABCD-EFGH-JKMN")).toBe("ABCDEFGHJKMN");
    expect(normalizeRecoveryCode(" abcd efgh jkmn ")).toBe("ABCDEFGHJKMN");
  });

  it("rejects a wrong length, look-alike symbols or a non-string", () => {
    for (const bad of ["ABCD", "ABCD-EFGH-JKMNP", "ABCD-EFGH-JKM0", "ABCD-EFGH-JKMI", undefined, 12, null]) {
      expectDomainError(() => normalizeRecoveryCode(bad), "INVALID_RECOVERY_CODE");
    }
  });

  it("formats by groups of four", () => {
    expect(formatRecoveryCode("ABCDEFGHJKMN")).toBe("ABCD-EFGH-JKMN");
  });
});

describe("user", () => {
  it("starts without an active business, then remembers the chosen one", () => {
    const user = createUser({ id: "user-1", phone: "+237650123456", now: NOW });
    expect(user.activeBusinessId).toBeNull();
    expect(withActiveBusiness(user, "biz-1").activeBusinessId).toBe("biz-1");
    expect(user.activeBusinessId).toBeNull();
  });
});
