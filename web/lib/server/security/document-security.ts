import crypto from "node:crypto";
import { decryptField, encryptField } from "@/lib/server/encryption";

export type DocumentType = "QUOTATION" | "INVOICE";

export interface IssuedDocumentSnapshot {
  version: 1;
  documentType: DocumentType;
  documentNumber: string;
  revisionNumber: number;
  issuedAt: string;
  currency: string;
  customerName: string | null;
  projectName: string | null;
  services: Array<{
    name: string;
    description: string | null;
    quantity?: number;
    unitPrice?: number;
    amount?: number;
  }>;
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
}

/**
 * Generates a cryptographically secure, URL-safe opaque verification token,
 * its SHA-256 lookup hash, and its AES-256-GCM encrypted form for storage.
 */
export function generateVerificationCredentials(): {
  plainToken: string;
  encryptedToken: string;
  tokenHash: string;
} {
  const plainToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = hashVerificationToken(plainToken);
  const encryptedToken = encryptField(plainToken)!;
  return { plainToken, encryptedToken, tokenHash };
}

/**
 * Computes SHA-256 hex digest of a raw public verification token.
 */
export function hashVerificationToken(rawToken: string): string {
  return crypto
    .createHash("sha256")
    .update(rawToken.trim(), "utf8")
    .digest("hex");
}

/**
 * Decrypts a stored verification token for authorized internal QR rendering only.
 */
export function decryptVerificationToken(
  encryptedToken: string | null | undefined
): string | null {
  if (!encryptedToken) return null;
  try {
    return decryptField(encryptedToken) || null;
  } catch {
    return null;
  }
}

/**
 * Validates that a candidate verification token has a safe opaque format
 * before hitting the database (prevents unnecessary queries & abuse).
 */
export function isValidVerificationTokenFormat(token: string): boolean {
  return /^[A-Za-z0-9_-]{24,64}$/.test(token.trim());
}

/**
 * Deterministic canonical JSON serialization (recursively sorts object keys).
 */
export function canonicalJsonStringify(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  return `{${sortedKeys
    .map((key) => `${JSON.stringify(key)}:${canonicalJsonStringify(obj[key])}`)
    .join(",")}}`;
}

/**
 * Computes SHA-256 integrity hash over a canonicalized issued document snapshot.
 */
export function computeSnapshotIntegrityHash(
  snapshot: IssuedDocumentSnapshot
): string {
  const canonical = canonicalJsonStringify(snapshot);
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
}

/**
 * Verifies a stored issued snapshot against its stored SHA-256 integrity hash
 * using constant-time comparison.
 */
export function verifySnapshotIntegrity(
  snapshot: unknown,
  storedHash: string | null | undefined
): boolean {
  if (!snapshot || !storedHash || typeof storedHash !== "string") return false;
  if (!/^[a-f0-9]{64}$/i.test(storedHash)) return false;
  const recomputed = computeSnapshotIntegrityHash(
    snapshot as IssuedDocumentSnapshot
  );
  const a = Buffer.from(recomputed, "hex");
  const b = Buffer.from(storedHash.toLowerCase(), "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Environment-aware base URL for QR verification links.
 */
export function getPublicVerifyUrl(plainToken: string): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000";

  const base = configured.replace(/\/+$/, "");
  return `${base}/verify/${encodeURIComponent(plainToken)}`;
}

// ---------------------------------------------------------------------------
// Dedicated in-memory rate limiter for public /api/verify/[token]
// ---------------------------------------------------------------------------
interface VerifyBucket {
  count: number;
  resetAt: number;
}
const verifyIpBuckets = new Map<string, VerifyBucket>();
const VERIFY_WINDOW_MS = 60_000; // 1 minute
const VERIFY_MAX_PER_WINDOW = 30;

export function checkVerifyRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  if (verifyIpBuckets.size > 5000) {
    for (const [k, v] of verifyIpBuckets.entries()) {
      if (v.resetAt <= now) verifyIpBuckets.delete(k);
    }
  }
  const key = ip || "unknown";
  let bucket = verifyIpBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + VERIFY_WINDOW_MS };
    verifyIpBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > VERIFY_MAX_PER_WINDOW) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}
