import { randomBytes, randomUUID } from "node:crypto";
import { Clock, IdGenerator, RecoveryCodeGenerator } from "../application/ports/system";

export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 12 random symbols (60 bits) from a cryptographic source. */
export class CryptoRecoveryCodeGenerator implements RecoveryCodeGenerator {
  next(): string {
    // 256 is a multiple of 32, so taking each byte modulo 32 is unbiased.
    return Array.from(randomBytes(12), (byte) => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]).join("");
  }
}

