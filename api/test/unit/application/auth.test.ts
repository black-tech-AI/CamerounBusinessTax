import { DeleteAccount } from "../../../src/application/use-cases/auth/delete-account";
import { Login } from "../../../src/application/use-cases/auth/login";
import { Logout } from "../../../src/application/use-cases/auth/logout";
import { RefreshSession } from "../../../src/application/use-cases/auth/refresh-session";
import { Register } from "../../../src/application/use-cases/auth/register";
import { ResetPassword } from "../../../src/application/use-cases/auth/reset-password";
import { LOCK_DURATION_MS, MAX_FAILED_ATTEMPTS } from "../../../src/domain/auth/login-attempts";
import { expectDomainErrorAsync } from "../../support/assertions";
import {
  FakeClock,
  FakeHasher,
  InMemoryAccountControl,
  InMemoryCredentials,
  InMemoryLoginHistory,
  InMemoryExportStorage,
  InMemoryReceiptStorage,
  InMemoryIdentityProvider,
  InMemoryUsers,
  SequentialRecoveryCodes,
} from "../../support/in-memory";

const PHONE = "+237650123456";
const PASSWORD = "motdepasse1";

function setup() {
  const identity = new InMemoryIdentityProvider();
  const credentials = new InMemoryCredentials();
  const users = new InMemoryUsers();
  const hasher = new FakeHasher();
  const clock = new FakeClock();
  const recoveryCodes = new SequentialRecoveryCodes();
  const receipts = new InMemoryReceiptStorage();
  const exports = new InMemoryExportStorage();
  const accounts = new InMemoryAccountControl(() => credentials.store.keys());
  const history = new InMemoryLoginHistory();
  const deps = { identity, credentials, users, accounts, history, hasher, recoveryCodes, clock };
  return {
    ...deps,
    register: new Register(deps),
    login: new Login(deps),
    reset: new ResetPassword(deps),
    logout: new Logout({ identity }),
    refresh: new RefreshSession({ identity }),
    receipts,
    exports,
    deleteAccount: new DeleteAccount({ identity, credentials, users, receipts, exports, clock }),
  };
}

describe("Register (UC1)", () => {
  it("creates the identity, the security data and the profile, signs the person in and shows a recovery code", async () => {
    const { register, identity, credentials, users } = setup();
    const result = await register.execute({ phone: "650 12 34 56", password: PASSWORD });

    expect(result.user).toMatchObject({ phone: PHONE, activeBusinessId: null });
    expect(result.session.accessToken).toBe(`access-${result.user.id}`);
    expect(await identity.findUserIdByPhone(PHONE)).toBe(result.user.id);
    expect(identity.passwords.get(result.user.id)).toBe(PASSWORD); // held by the identity provider only
    expect(await users.find(result.user.id)).toEqual(result.user);

    expect(result.recoveryCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const stored = await credentials.find(result.user.id);
    const plainCode = result.recoveryCode.replace(/-/g, "");
    expect(stored?.recoveryCodeHash).not.toBe(plainCode); // not stored as shown
    expect(stored?.recoveryCodeHash).toBe(`hashed(${plainCode})`); // went through the hasher
    expect(JSON.stringify(stored)).not.toContain(PASSWORD); // our table never holds the password
    expect(stored?.attempts).toEqual({ failedAttempts: 0, lockedUntil: null });
  });

  it("refuses a number that already has an account", async () => {
    const { register } = setup();
    await register.execute({ phone: PHONE, password: PASSWORD });
    const error = await expectDomainErrorAsync(
      () => register.execute({ phone: "+237 650 12 34 56", password: "autrepasse2" }),
      "PHONE_ALREADY_REGISTERED",
    );
    expect(error.details).toEqual({ field: "phone" });
  });

  it("never changes the password of an existing account", async () => {
    const { register, identity } = setup();
    const { user } = await register.execute({ phone: PHONE, password: PASSWORD });
    await register.execute({ phone: PHONE, password: "autrepasse2" }).catch(() => undefined);
    expect(identity.passwords.get(user.id)).toBe(PASSWORD);
  });

  it("lets only one of two simultaneous registrations through", async () => {
    const { register } = setup();
    const results = await Promise.allSettled([
      register.execute({ phone: PHONE, password: PASSWORD }),
      register.execute({ phone: PHONE, password: PASSWORD }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: "PHONE_ALREADY_REGISTERED" });
  });

  it("adopts the leftover identity of an interrupted registration", async () => {
    const { register, identity } = setup();
    const orphanId = await identity.createUser(PHONE, "ancien-secret1");
    const { user } = await register.execute({ phone: PHONE, password: PASSWORD });
    expect(user.id).toBe(orphanId);
    expect(identity.passwords.get(orphanId)).toBe(PASSWORD);
  });

  it("removes the half-created account when a later step fails, so the person can retry", async () => {
    const { register, identity, users } = setup();
    jest.spyOn(identity, "signIn").mockRejectedValueOnce(new Error("Supabase unavailable"));
    await expect(register.execute({ phone: PHONE, password: PASSWORD })).rejects.toThrow("Supabase unavailable");
    expect(identity.deleted).toHaveLength(1);
    expect(await identity.findUserIdByPhone(PHONE)).toBeNull();
    const { user } = await register.execute({ phone: PHONE, password: PASSWORD });
    expect(await users.find(user.id)).not.toBeNull();
  });

  it("rejects an invalid number or a weak password", async () => {
    const { register, identity } = setup();
    await expectDomainErrorAsync(() => register.execute({ phone: "123", password: PASSWORD }), "INVALID_PHONE");
    await expectDomainErrorAsync(() => register.execute({ phone: PHONE, password: "court" }), "WEAK_PASSWORD");
    expect(identity.idByPhone.size).toBe(0);
  });
});

describe("Login (UC2)", () => {
  async function registered() {
    const ctx = setup();
    const { user } = await ctx.register.execute({ phone: PHONE, password: PASSWORD });
    return { ...ctx, userId: user.id };
  }

  it("signs in with the right number and password", async () => {
    const { login, userId } = await registered();
    const result = await login.execute({ phone: "+237650123456", password: PASSWORD });
    expect(result.user.id).toBe(userId);
    expect(result.session.accessToken).toBe(`access-${userId}`);
  });

  it("answers the same way for a wrong password and an unknown number", async () => {
    const { login } = await registered();
    const wrong = await expectDomainErrorAsync(
      () => login.execute({ phone: PHONE, password: "mauvais1x" }),
      "INVALID_CREDENTIALS",
    );
    const unknown = await expectDomainErrorAsync(
      () => login.execute({ phone: "699999999", password: PASSWORD }),
      "INVALID_CREDENTIALS",
    );
    expect(wrong.message).toBe("Mot de passe incorrect, réessayez");
    expect(unknown.message).toBe(wrong.message);
  });

  it("rejects a badly formed number before anything else", async () => {
    const { login } = await registered();
    const error = await expectDomainErrorAsync(
      () => login.execute({ phone: "123", password: PASSWORD }),
      "INVALID_PHONE",
    );
    expect(error.message).toBe("Ce numéro ne semble pas correct");
  });

  it("locks the account for 15 minutes at the fifth failure", async () => {
    const { login, clock } = await registered();
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i += 1) {
      await expectDomainErrorAsync(() => login.execute({ phone: PHONE, password: "mauvais1x" }), "INVALID_CREDENTIALS");
    }
    const locked = await expectDomainErrorAsync(
      () => login.execute({ phone: PHONE, password: "mauvais1x" }),
      "ACCOUNT_LOCKED",
    );
    expect(locked.details).toEqual({ retryAfterSeconds: LOCK_DURATION_MS / 1000 });
    expect(locked.message).toBe("Trop de tentatives. Réessayez dans 15 minutes");

    // Even the right password is refused while the lock lasts.
    clock.advance(LOCK_DURATION_MS - 1000);
    const stillLocked = await expectDomainErrorAsync(
      () => login.execute({ phone: PHONE, password: PASSWORD }),
      "ACCOUNT_LOCKED",
    );
    expect(stillLocked.details).toEqual({ retryAfterSeconds: 1 });

    clock.advance(1000);
    await expect(login.execute({ phone: PHONE, password: PASSWORD })).resolves.toBeDefined();
  });

  it("does not check the password at all while locked", async () => {
    const { login, identity } = await registered();
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i += 1) {
      await login.execute({ phone: PHONE, password: "mauvais1x" }).catch(() => undefined);
    }
    const before = identity.signInCalls;
    await login.execute({ phone: PHONE, password: PASSWORD }).catch(() => undefined);
    expect(identity.signInCalls).toBe(before);
  });

  it("lets the right password through on the fifth try", async () => {
    const { login } = await registered();
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i += 1) {
      await login.execute({ phone: PHONE, password: "mauvais1x" }).catch(() => undefined);
    }
    await expect(login.execute({ phone: PHONE, password: PASSWORD })).resolves.toBeDefined();
    // ... and the lock it triggered while counting is cleared.
    await expect(login.execute({ phone: PHONE, password: PASSWORD })).resolves.toBeDefined();
  });

  it("forgets earlier failures after a success", async () => {
    const { login } = await registered();
    for (let round = 0; round < 3; round += 1) {
      for (let i = 0; i < MAX_FAILED_ATTEMPTS - 1; i += 1) {
        await expectDomainErrorAsync(
          () => login.execute({ phone: PHONE, password: "mauvais1x" }),
          "INVALID_CREDENTIALS",
        );
      }
      await login.execute({ phone: PHONE, password: PASSWORD });
    }
  });

  it("cannot be brute-forced with parallel guesses", async () => {
    const { login, identity } = await registered();
    const before = identity.signInCalls;
    const guesses = Array.from({ length: 50 }, (_, i) =>
      login.execute({ phone: PHONE, password: `guess${i}xx` }).catch(() => undefined),
    );
    await Promise.all(guesses);
    expect(identity.signInCalls - before).toBeLessThanOrEqual(MAX_FAILED_ATTEMPTS);
  });

  it("rebuilds a missing profile", async () => {
    const { login, users, userId } = await registered();
    users.store.clear();
    const result = await login.execute({ phone: PHONE, password: PASSWORD });
    expect(result.user).toMatchObject({ id: userId, phone: PHONE });
    expect(await users.find(userId)).not.toBeNull();
  });

  it("refuses an identity that has no credential", async () => {
    const { login, identity } = await registered();
    await identity.createUser("+237677777777", PASSWORD);
    await expectDomainErrorAsync(
      () => login.execute({ phone: "677777777", password: PASSWORD }),
      "INVALID_CREDENTIALS",
    );
  });
});

describe("ResetPassword (UC3, recovery code)", () => {
  async function registered() {
    const ctx = setup();
    const { user, recoveryCode } = await ctx.register.execute({ phone: PHONE, password: PASSWORD });
    return { ...ctx, userId: user.id, recoveryCode };
  }

  it("replaces the password, issues a new code, unlocks the account and ends old sessions", async () => {
    const { reset, login, userId, identity, credentials, recoveryCode } = await registered();
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i += 1) {
      await login.execute({ phone: PHONE, password: "mauvais1x" }).catch(() => undefined);
    }

    // The code is accepted the way it is shown, or typed in lower case without dashes.
    const result = await reset.execute({
      phone: PHONE,
      recoveryCode: recoveryCode.replace(/-/g, "").toLowerCase(),
      newPassword: "nouveau123",
    });

    expect(result.recoveryCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(result.recoveryCode).not.toBe(recoveryCode);
    expect(identity.revoked).toContain(userId);
    expect((await credentials.find(userId))?.attempts).toEqual({ failedAttempts: 0, lockedUntil: null });
    await expectDomainErrorAsync(() => login.execute({ phone: PHONE, password: PASSWORD }), "INVALID_CREDENTIALS");
    await expect(login.execute({ phone: PHONE, password: "nouveau123" })).resolves.toBeDefined();
  });

  it("works only once: the old code is replaced", async () => {
    const { reset, recoveryCode } = await registered();
    await reset.execute({ phone: PHONE, recoveryCode, newPassword: "nouveau123" });
    await expectDomainErrorAsync(
      () => reset.execute({ phone: PHONE, recoveryCode, newPassword: "encore1234" }),
      "INVALID_RECOVERY_CODE",
    );
  });

  it("answers the same way for a wrong code and an unknown number, and keeps the password", async () => {
    const { reset, identity, userId } = await registered();
    const wrong = await expectDomainErrorAsync(
      () => reset.execute({ phone: PHONE, recoveryCode: "ABCD-EFGH-JKMN", newPassword: "nouveau123" }),
      "INVALID_RECOVERY_CODE",
    );
    const unknown = await expectDomainErrorAsync(
      () => reset.execute({ phone: "699999999", recoveryCode: "ABCD-EFGH-JKMN", newPassword: "nouveau123" }),
      "INVALID_RECOVERY_CODE",
    );
    expect(unknown.message).toBe(wrong.message);
    expect(identity.passwords.get(userId)).toBe(PASSWORD);
  });

  it("rejects a malformed code or a weak password without counting an attempt", async () => {
    const { reset, credentials, userId, recoveryCode } = await registered();
    await expectDomainErrorAsync(
      () => reset.execute({ phone: PHONE, recoveryCode: "abc", newPassword: "nouveau123" }),
      "INVALID_RECOVERY_CODE",
    );
    await expectDomainErrorAsync(
      () => reset.execute({ phone: PHONE, recoveryCode, newPassword: "court" }),
      "WEAK_PASSWORD",
    );
    expect((await credentials.find(userId))?.recoveryAttempts.failedAttempts).toBe(0);
  });

  it("locks guesses after 5 wrong codes, even in parallel, without blocking the normal login", async () => {
    const { reset, login, hasher, recoveryCode } = await registered();
    const before = hasher.verifyCalls;
    await Promise.all(
      Array.from({ length: 30 }, () =>
        reset
          .execute({ phone: PHONE, recoveryCode: "ABCD-EFGH-JKMN", newPassword: "nouveau123" })
          .catch(() => undefined),
      ),
    );
    expect(hasher.verifyCalls - before).toBeLessThanOrEqual(MAX_FAILED_ATTEMPTS);

    // The right code is refused during the lock ...
    await expectDomainErrorAsync(
      () => reset.execute({ phone: PHONE, recoveryCode, newPassword: "nouveau123" }),
      "ACCOUNT_LOCKED",
    );
    // ... but signing in with the password still works.
    await expect(login.execute({ phone: PHONE, password: PASSWORD })).resolves.toBeDefined();
  });
});

describe("RefreshSession", () => {
  it("renews a session from a valid refresh token", async () => {
    const { refresh } = setup();
    const session = await refresh.execute({ refreshToken: "refresh-00000000-0000-4000-8000-000000000001" });
    expect(session.accessToken).toBe("access-00000000-0000-4000-8000-000000000001");
  });

  it("refuses an invalid or missing refresh token", async () => {
    const { refresh } = setup();
    await expectDomainErrorAsync(() => refresh.execute({ refreshToken: "garbage" }), "SESSION_EXPIRED");
    await expectDomainErrorAsync(() => refresh.execute({ refreshToken: "" }), "SESSION_EXPIRED");
  });
});

describe("Logout", () => {
  it("revokes the sessions of the user", async () => {
    const { logout, identity } = setup();
    await logout.execute({ userId: "uid-9" });
    expect(identity.revoked).toEqual(["uid-9"]);
  });
});

describe("DeleteAccount", () => {
  async function registered() {
    const ctx = setup();
    const { user } = await ctx.register.execute({ phone: PHONE, password: PASSWORD });
    ctx.receipts.files.set(`users/${user.id}/receipts/photo-0001.jpg`, { contentType: "image/jpeg", sizeBytes: 10 });
    ctx.receipts.files.set(`users/other-user/receipts/photo-0002.jpg`, { contentType: "image/jpeg", sizeBytes: 10 });
    ctx.exports.files.set(`users/${user.id}/exports/year/DSF.pdf`, {
      content: new Uint8Array([1]),
      contentType: "application/pdf",
    });
    return { ...ctx, userId: user.id };
  }

  it("deletes the identity and the account's files, and only those", async () => {
    const { deleteAccount, userId, identity, receipts, exports } = await registered();
    await deleteAccount.execute({ userId, password: PASSWORD });

    expect(identity.deleted).toEqual([userId]);
    expect(await identity.findUserIdByPhone(PHONE)).toBeNull();
    expect([...receipts.files.keys()]).toEqual(["users/other-user/receipts/photo-0002.jpg"]);
    expect(exports.files.size).toBe(0);
  });

  it("refuses a wrong password and deletes nothing", async () => {
    const { deleteAccount, userId, identity, receipts } = await registered();
    await expectDomainErrorAsync(() => deleteAccount.execute({ userId, password: "mauvais1x" }), "INVALID_CREDENTIALS");
    expect(identity.deleted).toEqual([]);
    expect(receipts.files.size).toBe(2);
  });

  it("counts wrong passwords like login attempts, and locks", async () => {
    const { deleteAccount, userId, identity } = await registered();
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i += 1) {
      await deleteAccount.execute({ userId, password: "mauvais1x" }).catch(() => undefined);
    }
    const before = identity.signInCalls;
    await expectDomainErrorAsync(() => deleteAccount.execute({ userId, password: PASSWORD }), "ACCOUNT_LOCKED");
    expect(identity.signInCalls).toBe(before);
    expect(identity.deleted).toEqual([]);
  });

  it("refuses an unknown user", async () => {
    const { deleteAccount } = await registered();
    await expectDomainErrorAsync(
      () => deleteAccount.execute({ userId: "nobody", password: PASSWORD }),
      "INVALID_CREDENTIALS",
    );
  });
});
