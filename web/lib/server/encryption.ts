import * as crypto from "crypto";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;

let cachedEncKey: Buffer | null = null;
let cachedHmacKey: Buffer | null = null;

function getEncryptionKey(): Buffer | null {
  if (cachedEncKey) return cachedEncKey;
  const raw = process.env.FIELD_ENCRYPTION_KEY;
  if (!raw) return null;

  const masterKey = Buffer.from(raw, "hex");
  if (masterKey.length !== 32) return null;

  cachedEncKey = Buffer.from(
    crypto.hkdfSync("sha256", masterKey, "Simpluxe CRM-enc", "field-encryption-v1", 32)
  );
  return cachedEncKey;
}

function getHmacKey(): Buffer | null {
  if (cachedHmacKey) return cachedHmacKey;
  const raw = process.env.FIELD_ENCRYPTION_KEY;
  if (!raw) return null;

  const masterKey = Buffer.from(raw, "hex");
  if (masterKey.length !== 32) return null;

  cachedHmacKey = Buffer.from(
    crypto.hkdfSync("sha256", masterKey, "Simpluxe CRM-enc", "field-hmac-v1", 32)
  );
  return cachedHmacKey;
}

export function encryptField(plaintext: string | null | undefined): string | null {
  if (plaintext === null || plaintext === undefined || plaintext === "") {
    return plaintext ?? null;
  }
  const key = getEncryptionKey();
  if (!key) return plaintext;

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
  const key = getEncryptionKey();
  if (!key) return ciphertext;

  try {
    const buf = Buffer.from(ciphertext, "base64");
    const minLen = IV_LEN + TAG_LEN + 1;
    if (buf.length < minLen) return ciphertext;

    const iv = buf.subarray(0, IV_LEN);
    const tag = buf.subarray(buf.length - TAG_LEN);
    const encrypted = buf.subarray(IV_LEN, buf.length - TAG_LEN);

    const decipher = crypto.createDecipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
    decipher.setAuthTag(tag);
    return decipher.update(encrypted, undefined, "utf8") + decipher.final("utf8");
  } catch {
    return ciphertext;
  }
}

export function hashField(value: string | null | undefined): string | null {
  if (!value) return null;
  const key = getHmacKey();
  const normalized = value.trim().toLowerCase();
  if (!key) return normalized;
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
