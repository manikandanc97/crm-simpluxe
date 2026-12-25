import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { AUTH_CACHE_SKIP_PREFIXES, extractBearerToken } from "./tokens";
import type { AuthCacheEntry } from "./types";

export const AUTH_CACHE_TTL_MS = 12_000;
const AUTH_CACHE_MAX_ENTRIES = 200;

export const authContextCache = new Map<string, AuthCacheEntry>();

function hashTokenKey(rawMaterial: string): string {
  return crypto.createHash("sha256").update(rawMaterial).digest("hex");
}

export function getCacheKeyFromRequest(request: NextRequest): string | null {
  const bearerToken = extractBearerToken(request);
  if (bearerToken) {
    return hashTokenKey(`bearer:${bearerToken}`);
  }

  const authCookies = request.cookies
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token") && c.value.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (authCookies.length === 0) {
    return null;
  }

  const serialized = authCookies.map((c) => `${c.name}=${c.value}`).join(";");
  return hashTokenKey(`cookie:${serialized}`);
}

export function shouldUseAuthCache(request: NextRequest): boolean {
  if (request.method !== "GET") {
    return false;
  }
  const pathname = request.nextUrl.pathname;
  if (AUTH_CACHE_SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return false;
  }
  return true;
}

export function sweepAuthCache(now: number) {
  for (const [key, entry] of authContextCache.entries()) {
    if (entry.expiresAt <= now) {
      authContextCache.delete(key);
    }
  }
  while (authContextCache.size >= AUTH_CACHE_MAX_ENTRIES) {
    const oldestKey = authContextCache.keys().next().value;
    if (!oldestKey) break;
    authContextCache.delete(oldestKey);
  }
}

export function invalidateAuthContextCache(userId?: string): void {
  if (!userId) {
    authContextCache.clear();
    return;
  }
  for (const [key, entry] of authContextCache.entries()) {
    if (entry.userId === userId) {
      authContextCache.delete(key);
    }
  }
}
