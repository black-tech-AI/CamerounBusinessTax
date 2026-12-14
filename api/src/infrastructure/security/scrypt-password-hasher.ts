import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { PasswordHasher } from "../../application/ports/system";

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
// 32 MiB of memory per hash; the parameters travel with each hash so they can be raised later.
const DEFAULTS = { N: 2 ** 15, r: 8, p: 1 };
const MAX_MEMORY = 128 * 1024 * 1024;

type Params = typeof DEFAULTS;

const derive = (password: string, salt: Buffer, { N, r, p }: Params): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, { N, r, p, maxmem: MAX_MEMORY }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });

/**
 * scrypt hashes stored as `scrypt$N$r$p$salt$hash` (base64). Uses Node's built-in `crypto`,
 * so nothing native has to be compiled for Cloud Functions.
 */
export class ScryptPasswordHasher implements PasswordHasher {
  async hash(plain: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const key = await derive(plain, salt, DEFAULTS);
    const { N, r, p } = DEFAULTS;
    return ["scrypt", N, r, p, salt.toString("base64"), key.toString("base64")].join("$");
  }

  async verify(plain: string, stored: string): Promise<boolean> {
    const parts = stored.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;

    const [N, r, p] = parts.slice(1, 4).map(Number);
    if (![N, r, p].every((value) => Number.isInteger(value) && value > 0)) return false;

    const salt = Buffer.from(parts[4], "base64");
    const expected = Buffer.from(parts[5], "base64");
    if (expected.length !== KEY_LENGTH) return false;

    try {
      const actual = await derive(plain, salt, { N, r, p });
      return timingSafeEqual(actual, expected);
    } catch {
      return false; // parameters beyond what this server accepts
    }
  }
}
