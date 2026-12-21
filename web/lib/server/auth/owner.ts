import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import { ApiError } from "@/lib/server/http";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string | null | undefined): string {
  return (email || "").trim().toLowerCase();
}

/**
 * Returns the normalized, validated server-only owner email from SUPER_ADMIN_EMAIL.
 * Fails closed (returns null) when missing or malformed.
 */
export function getConfiguredOwnerEmail(): string | null {
  const raw = process.env.SUPER_ADMIN_EMAIL;
  if (!raw || typeof raw !== "string") {
    return null;
  }

  const normalized = normalizeEmail(raw);
  if (!normalized || !EMAIL_PATTERN.test(normalized)) {
    return null;
  }

  return normalized;
}

export function isOwnerConfigured(): boolean {
  return getConfiguredOwnerEmail() !== null;
}

/**
 * Returns the configured owner email or throws 503 (fail closed).
 */
export function requireConfiguredOwnerEmail(): string {
  const ownerEmail = getConfiguredOwnerEmail();
  if (!ownerEmail) {
    throw new ApiError(
      503,
      "Owner authentication is not configured. Set a valid SUPER_ADMIN_EMAIL environment variable.",
      "OWNER_CONFIG_MISSING"
    );
  }
  return ownerEmail;
}

/**
 * Returns server-configured demo account identifiers (if any).
 */
export function getConfiguredDemoIdentity(): {
  userId: string | null;
  email: string | null;
  username: string | null;
} {
  const rawId = process.env.DEMO_ACCOUNT_USER_ID?.trim() || null;
  const rawEmail = normalizeEmail(process.env.DEMO_ACCOUNT_EMAIL);
  const email = rawEmail && EMAIL_PATTERN.test(rawEmail) ? rawEmail : null;
  const rawUsername = normalizeEmail(process.env.DEMO_ACCOUNT_USERNAME);
  const username = rawUsername || null;
  return { userId: rawId, email, username };
}

/**
 * Resolves a demo username or email identifier server-side to the internal
 * Supabase Auth demo email identity. Returns null for any non-demo identifier.
 */
export function resolveDemoLoginEmail(identifier: string | null | undefined): string | null {
  const normalized = normalizeEmail(identifier);
  if (!normalized) return null;

  const ownerEmail = getConfiguredOwnerEmail();
  if (ownerEmail && normalized === ownerEmail) {
    return null;
  }

  const demo = getConfiguredDemoIdentity();
  if (!demo.email) {
    return null;
  }

  if (demo.username && normalized === demo.username) {
    return demo.email;
  }

  if (normalized === demo.email) {
    return demo.email;
  }

  return null;
}

/**
 * Checks whether a Supabase or DB user identity matches the controlled demo account.
 * Never grants owner privileges even if misconfigured.
 */
export function isDemoAccountIdentity(user: {
  id?: string | null;
  email?: string | null;
} | null | undefined): boolean {
  if (!user) return false;
  const demo = getConfiguredDemoIdentity();
  if (!demo.userId && !demo.email) {
    return false;
  }

  if (demo.userId && user.id && user.id.trim() === demo.userId) {
    return true;
  }

  if (demo.email && user.email && normalizeEmail(user.email) === demo.email) {
    return true;
  }

  return false;
}

/**
 * Checks whether the given email matches the configured demo account email.
 */
export function isConfiguredDemoEmail(email: string | null | undefined): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const demo = getConfiguredDemoIdentity();
  return Boolean(demo.email && normalized === demo.email);
}

/**
 * Validates that the Supabase user authenticated via Google OAuth using only
 * trusted server-side Supabase Auth fields (app_metadata, identities, email_confirmed_at).
 * Never trusts user_metadata or client-provided fields.
 */
export function hasVerifiedGoogleIdentity(
  supabaseUser: SupabaseAuthUser | null | undefined
): boolean {
  if (!supabaseUser || !supabaseUser.id) {
    return false;
  }

  const email = normalizeEmail(supabaseUser.email);
  if (!email || !EMAIL_PATTERN.test(email)) {
    return false;
  }

  // Must have a server-confirmed email timestamp (populated by Supabase Auth
  // on verified Google OAuth identities or verified top-level JWT claim).
  if (!supabaseUser.email_confirmed_at) {
    return false;
  }

  const appMeta = (supabaseUser.app_metadata || {}) as Record<string, unknown>;
  const provider =
    typeof appMeta.provider === "string" ? appMeta.provider.toLowerCase() : "";
  const providers = Array.isArray(appMeta.providers)
    ? appMeta.providers
        .filter((p): p is string => typeof p === "string")
        .map((p) => p.toLowerCase())
    : [];

  const hasGoogleAppMeta = provider === "google" || providers.includes("google");

  // When live user identities are present from getUser() / exchangeCodeForSession(),
  // require a confirmed Google identity record.
  const hasIdentitiesArray = Array.isArray(supabaseUser.identities);
  const hasGoogleIdentityRecord = hasIdentitiesArray
    ? supabaseUser.identities!.some(
        (identity) =>
          typeof identity?.provider === "string" &&
          identity.provider.toLowerCase() === "google"
      )
    : false;

  if (hasIdentitiesArray) {
    return hasGoogleIdentityRecord;
  }

  return hasGoogleAppMeta;
}

/**
 * Returns true ONLY if:
 * 1. SUPER_ADMIN_EMAIL is validly configured on the server (fail closed otherwise).
 * 2. The Supabase user has a verified Google OAuth identity.
 * 3. The verified email exactly matches SUPER_ADMIN_EMAIL (case-insensitive).
 * 4. The identity does not collide with the configured demo account.
 */
export function isAuthorizedOwnerUser(
  supabaseUser: SupabaseAuthUser | null | undefined
): boolean {
  const ownerEmail = getConfiguredOwnerEmail();
  if (!ownerEmail || !supabaseUser) {
    return false;
  }

  if (isDemoAccountIdentity(supabaseUser)) {
    return false;
  }

  const email = normalizeEmail(supabaseUser.email);
  if (email !== ownerEmail) {
    return false;
  }

  return hasVerifiedGoogleIdentity(supabaseUser);
}

/**
 * Asserts that the verified Supabase user is the sole authorized production owner.
 * Fails closed with 503 if owner configuration is missing/invalid, or 403 otherwise.
 */
export function assertAuthorizedOwner(
  supabaseUser: SupabaseAuthUser | null | undefined
): void {
  const ownerEmail = requireConfiguredOwnerEmail();

  if (!supabaseUser) {
    throw new ApiError(401, "Authentication required.", "UNAUTHORIZED");
  }

  if (isDemoAccountIdentity(supabaseUser)) {
    throw new ApiError(
      403,
      "Demo accounts cannot access production owner resources.",
      "FORBIDDEN"
    );
  }

  const email = normalizeEmail(supabaseUser.email);
  if (email !== ownerEmail || !hasVerifiedGoogleIdentity(supabaseUser)) {
    throw new ApiError(
      403,
      "Access denied. This application is restricted to the authorized owner Google account.",
      "OWNER_UNAUTHORIZED"
    );
  }
}

/**
 * Centralized owner authorization check for API route handlers that already have
 * a verified AuthContext from requireAuthContext().
 */
export function isAuthorizedOwnerContext(user: {
  id?: string | null;
  email?: string | null;
  isSuperAdmin?: boolean;
}): boolean {
  const ownerEmail = getConfiguredOwnerEmail();
  if (!ownerEmail) {
    return false;
  }
  if (isDemoAccountIdentity(user)) {
    return false;
  }
  return (
    user.isSuperAdmin === true && normalizeEmail(user.email) === ownerEmail
  );
}

/**
 * Asserts owner-only API access after requireAuthContext().
 * Fails closed with 503 if SUPER_ADMIN_EMAIL is missing/invalid, or 403 otherwise.
 */
export function assertOwnerApiAccess(user: {
  id?: string | null;
  email?: string | null;
  isSuperAdmin?: boolean;
}): void {
  requireConfiguredOwnerEmail();

  if (!isAuthorizedOwnerContext(user)) {
    throw new ApiError(
      403,
      "Only the authorized Super Admin owner can perform this action.",
      "FORBIDDEN"
    );
  }
}
