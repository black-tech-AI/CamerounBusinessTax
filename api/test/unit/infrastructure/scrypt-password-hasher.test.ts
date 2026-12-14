import { ScryptPasswordHasher } from "../../../src/infrastructure/security/scrypt-password-hasher";

describe("ScryptPasswordHasher (real scrypt)", () => {
  const hasher = new ScryptPasswordHasher();

  it("verifies the right password and refuses a wrong one", async () => {
    const hash = await hasher.hash("motdepasse1");
    expect(await hasher.verify("motdepasse1", hash)).toBe(true);
    expect(await hasher.verify("motdepasse2", hash)).toBe(false);
    expect(await hasher.verify("", hash)).toBe(false);
  });

  it("never stores the password and salts every hash", async () => {
    const [a, b] = await Promise.all([hasher.hash("motdepasse1"), hasher.hash("motdepasse1")]);
    expect(a).not.toContain("motdepasse1");
    expect(a).not.toBe(b);
    expect(await hasher.verify("motdepasse1", b)).toBe(true);
  });

  it("writes the parameters in the hash so they can be raised later", async () => {
    const [scheme, n, r, p] = (await hasher.hash("motdepasse1")).split("$");
    expect([scheme, n, r, p]).toEqual(["scrypt", String(2 ** 15), "8", "1"]);
  });

  it("treats accents consistently whatever the keyboard's Unicode form", async () => {
    const hash = await hasher.hash("mot2passé1"); // é as one character
    expect(await hasher.verify("mot2passe\u0301" + "1", hash)).toBe(true); // e + combining accent
  });

  it("refuses malformed hashes instead of throwing", async () => {
    for (const bad of [
      "",
      "plain",
      "bcrypt$a$b$c$d$e",
      "scrypt$x$8$1$AAAA$AAAA",
      "scrypt$32768$8$1$AAAA$AAAA",
      "scrypt$32768$8$1",
    ]) {
      expect(await hasher.verify("motdepasse1", bad)).toBe(false);
    }
  });

  it("refuses hashes asking for more memory than the server allows", async () => {
    const huge = `scrypt$${2 ** 24}$8$1$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(64).toString("base64")}`;
    expect(await hasher.verify("motdepasse1", huge)).toBe(false);
  });
});
