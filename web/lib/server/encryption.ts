import * as crypto from "crypto";
import { ApiError } from "./http";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;

let cachedEncKey: Buffer | null = null;
let cachedHmacKey: Buffer | null = null;

function getMasterKey(): Buffer {
  const raw = process.env.FIELD_ENCRYPTION_KEY;
  if (!raw || !/^[0-9a-f]{64}$/i.test(raw)) {
    throw new ApiError(503, "Field encryption is not configured for this database.", "FIELD_ENCRYPTION_CONFIG");
  }
  return Buffer.from(raw, "hex");
}

function getEncryptionKey(): Buffer {
  if (cachedEncKey) return cachedEncKey;
  // Historical HKDF salt — do NOT rename or existing encrypted rows cannot be decrypted.
  cachedEncKey = Buffer.from(
    crypto.hkdfSync("sha256", getMasterKey(), "clixprocrm-enc", "field-encryption-v1", 32)
  );
  return cachedEncKey;
}

function getHmacKey(): Buffer {
  if (cachedHmacKey) return cachedHmacKey;

  // Historical HKDF salt — do NOT rename or existing HMAC lookup hashes will not match.
  cachedHmacKey = Buffer.from(
    crypto.hkdfSync("sha256", getMasterKey(), "clixprocrm-enc", "field-hmac-v1", 32)
  );
  return cachedHmacKey;
}

export function encryptField(plaintext: string | null | undefined): string | null {
  if (plaintext === null || plaintext === undefined || plaintext === "") {
    return plaintext ?? null;
  }
  const key = getEncryptionKey();

  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, encrypted, tag]).toString("base64");
}

export function decryptField(ciphertext: string | null | undefined): string | null {
  if (ciphertext === null || ciphertext === undefined || ciphertext === "") {
    return ciphertext ?? null;
  }
  // Historical records include plaintext fields from before encryption.
  // Only the canonical, sufficiently long base64 envelope enters decryption.
  const buf = Buffer.from(ciphertext, "base64");
  if (buf.length <= IV_LEN + TAG_LEN || buf.toString("base64") !== ciphertext) return ciphertext;
  const key = getEncryptionKey();

  try {
    const iv = buf.subarray(0, IV_LEN);
    const tag = buf.subarray(buf.length - TAG_LEN);
    const encrypted = buf.subarray(IV_LEN, buf.length - TAG_LEN);

    const decipher = crypto.createDecipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
    decipher.setAuthTag(tag);
    return decipher.update(encrypted, undefined, "utf8") + decipher.final("utf8");
  } catch {
    throw new ApiError(503, "Stored encrypted fields could not be read with the configured field key.", "FIELD_DECRYPTION_FAILED");
  }
}

export function hashField(value: string | null | undefined): string | null {
  if (!value) return null;
  const key = getHmacKey();
  const normalized = value.trim().toLowerCase();
  return crypto.createHmac("sha256", key).update(normalized, "utf8").digest("hex");
}

export function encryptWithHash(value: string | null | undefined): {
  encrypted: string | null;
  hash: string | null;
} {
  return {
    encrypted: encryptField(value),
    hash: hashField(value),
  };
}

export function decryptFields<T extends Record<string, unknown>>(
  obj: T,
  fields: (keyof T)[]
): T {
  const target = obj as Record<keyof T, unknown>;
  for (const field of fields) {
    const value = obj[field];
    if (value !== undefined) {
      target[field] = decryptField(
        typeof value === "string" ? value : value === null ? null : undefined
      );
    }
  }
  return obj;
}
