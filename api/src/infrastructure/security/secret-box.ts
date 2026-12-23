import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { SecretBox, SessionTokens } from "../../application/ports/admin";

/** AES-256-GCM. Sealed form: `v1.<iv>.<tag>.<ciphertext>` (base64url). The key never leaves the server. */
export class AesSecretBox implements SecretBox {
  private readonly key: Buffer;

  constructor(base64Key: string) {
    this.key = Buffer.from(base64Key, "base64");
    if (this.key.length !== 32) throw new Error("ADMIN_ENCRYPTION_KEY must be 32 bytes encoded in base64");
  }

  seal(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return ["v1", iv, cipher.getAuthTag(), data]
      .map((p) => (typeof p === "string" ? p : p.toString("base64url")))
      .join(".");
  }

  open(sealed: string): string {
    const [version, iv, tag, data] = sealed.split(".");
    if (version !== "v1" || !iv || !tag || !data) throw new Error("Unknown sealed format");
    const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  }
}

/** 256-bit random tokens; the database keeps only the SHA-256 hash. */
export class RandomSessionTokens implements SessionTokens {
  generate(): string {
    return randomBytes(32).toString("base64url");
  }
  hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
