import { AesSecretBox, RandomSessionTokens } from "../../../src/infrastructure/security/secret-box";
import { Rfc6238Totp, base32Decode, base32Encode, hotp } from "../../../src/infrastructure/security/totp";
import { assertValidAdminPassword, isSessionAlive, normalizeEmail } from "../../../src/domain/admin/admin";
import { expectDomainError } from "../../support/assertions";

const RFC_SECRET = Buffer.from("12345678901234567890");

describe("TOTP (RFC 6238)", () => {
  it("matches the RFC test vectors (SHA-1, last 6 digits)", () => {
    expect(hotp(RFC_SECRET, Math.floor(59 / 30))).toBe("287082");
    expect(hotp(RFC_SECRET, Math.floor(1111111109 / 30))).toBe("081804");
    expect(hotp(RFC_SECRET, Math.floor(1234567890 / 30))).toBe("005924");
  });

  it("encodes and decodes base32", () => {
    expect(base32Encode(RFC_SECRET)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ").equals(RFC_SECRET)).toBe(true);
    expect(() => base32Decode("1!")).toThrow();
  });

  it("accepts the previous, current and next step only", () => {
    const totp = new Rfc6238Totp();
    const secret = base32Encode(RFC_SECRET);
    const t = 1111111109 * 1000;
    const step = Math.floor(1111111109 / 30);
    expect(totp.verify(secret, "081804", t)).toBe(step);
    expect(totp.verify(secret, "081804", t + 30_000)).toBe(step);
    expect(totp.verify(secret, "081804", t - 30_000)).toBe(step);
    expect(totp.verify(secret, "081804", t + 90_000)).toBeNull();
    expect(totp.verify(secret, "000000", t)).toBeNull();
  });

  it("generates distinct 160-bit secrets and an otpauth URI", () => {
    const totp = new Rfc6238Totp();
    const a = totp.newSecret();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(totp.newSecret()).not.toBe(a);
    const uri = totp.uri("a@b.org", a);
    expect(uri).toContain("otpauth://totp/");
    expect(uri).toContain(`secret=${a}`);
  });
});

describe("secrets at rest", () => {
  const key = Buffer.alloc(32, 1).toString("base64");

  it("seals and opens, with a fresh IV each time", () => {
    const box = new AesSecretBox(key);
    const one = box.seal("JBSWY3DPEHPK3PXP");
    expect(one).not.toContain("JBSWY3DPEHPK3PXP");
    expect(box.seal("JBSWY3DPEHPK3PXP")).not.toBe(one);
    expect(box.open(one)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("refuses tampered data, another key and a wrong key size", () => {
    const sealed = new AesSecretBox(key).seal("secret");
    const parts = sealed.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => new AesSecretBox(key).open(parts.join("."))).toThrow();
    expect(() => new AesSecretBox(Buffer.alloc(32, 2).toString("base64")).open(sealed)).toThrow();
    expect(() => new AesSecretBox("c2hvcnQ=")).toThrow();
  });

  it("hashes session tokens deterministically and never stores them", () => {
    const tokens = new RandomSessionTokens();
    const token = tokens.generate();
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(tokens.generate()).not.toBe(token);
    expect(tokens.hash(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(tokens.hash(token)).toBe(tokens.hash(token));
    expect(tokens.hash(token)).not.toContain(token);
  });
});

describe("admin domain rules", () => {
  it("normalizes e-mails", () => {
    expect(normalizeEmail("  Root@Example.ORG ")).toBe("root@example.org");
    expect(normalizeEmail("nope")).toBeNull();
    expect(normalizeEmail(12)).toBeNull();
  });

  it("requires 12 characters, a letter and a digit", () => {
    expect(assertValidAdminPassword("Abcdefghijk1")).toBe("Abcdefghijk1");
    for (const bad of ["Abcdefghij1", "abcdefghijkl", "123456789012", 5]) {
      expectDomainError(() => assertValidAdminPassword(bad), "WEAK_ADMIN_PASSWORD");
    }
  });

  it("session liveness", () => {
    const base = { tokenHash: "h", adminId: "a", createdAt: 0, lastSeenAt: 0, expiresAt: 8 * 3600_000 };
    expect(isSessionAlive({ ...base, state: "ACTIVE" }, 29 * 60_000)).toBe(true);
    expect(isSessionAlive({ ...base, state: "ACTIVE" }, 31 * 60_000)).toBe(false);
    expect(isSessionAlive({ ...base, state: "PENDING_2FA", expiresAt: 600_000 }, 599_000)).toBe(true);
    expect(isSessionAlive({ ...base, state: "PENDING_2FA", expiresAt: 600_000 }, 600_000)).toBe(false);
  });
});
