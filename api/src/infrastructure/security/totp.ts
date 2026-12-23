import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { TotpService } from "../../application/ports/admin";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of text.replace(/=+$/, "").toUpperCase()) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error("Invalid base32 character");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** The 6-digit code of RFC 4226 (HMAC-SHA1) for a counter value. */
export function hotp(secret: Buffer, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", secret).update(message).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const binary = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

/** RFC 6238 TOTP, compatible with Google Authenticator, Microsoft Authenticator, Authy... */
export class Rfc6238Totp implements TotpService {
  constructor(private readonly issuer = "Cameroun Business Tax") {}

  newSecret(): string {
    return base32Encode(randomBytes(20)); // 160 bits
  }

  uri(email: string, secret: string): string {
    const label = encodeURIComponent(`${this.issuer}:${email}`);
    return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(this.issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
  }

  verify(secret: string, code: string, now: number): number | null {
    const key = base32Decode(secret);
    const current = Math.floor(now / 1000 / STEP_SECONDS);
    const given = Buffer.from(code);
    for (const step of [current, current - 1, current + 1]) {
      const expected = Buffer.from(hotp(key, step));
      if (expected.length === given.length && timingSafeEqual(expected, given)) return step;
    }
    return null;
  }
}
