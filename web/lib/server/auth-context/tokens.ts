import { createClient as createSupabaseClient, type User as SupabaseAuthUser } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";
import { DB_MODE_COOKIE, getSupabasePublicConfig } from "@/lib/supabase/config";
import { ApiError } from "../http";

export const AUTH_CACHE_SKIP_PREFIXES = [
  "/api/auth/account",
  "/api/auth/demo-account",
  "/api/auth/mfa/",
  "/api/auth/sessions/",
  "/api/auth/privacy/",
  "/api/auth/logout",
] as const;

export function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function decodeJwtIatFromToken(token: string | null | undefined): number | undefined {
  if (!token) return undefined;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return undefined;
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    ) as { iat?: unknown };
    return typeof payload.iat === "number" && Number.isFinite(payload.iat)
      ? payload.iat
      : undefined;
  } catch {
    return undefined;
  }
}

export function extractTokenIatSeconds(request: NextRequest): number | undefined {
  const bearer = extractBearerToken(request);
  if (bearer) {
    return decodeJwtIatFromToken(bearer);
  }

  // Fallback: inspect Supabase SSR auth cookie JWT payload
  const authCookies = request.cookies
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token") && c.value.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (authCookies.length === 0) {
    return undefined;
  }

  const combined = authCookies.map((c) => c.value).join("");
  const raw = combined.startsWith("base64-")
    ? (() => {
        try {
          return Buffer.from(combined.slice(7), "base64url").toString("utf8");
        } catch {
          return "";
        }
      })()
    : combined;

  try {
    const parsed = JSON.parse(raw) as unknown;
    const accessToken = Array.isArray(parsed)
      ? (typeof parsed[0] === "string" ? parsed[0] : undefined)
      : (parsed && typeof parsed === "object" && "access_token" in parsed && typeof (parsed as { access_token?: unknown }).access_token === "string"
          ? (parsed as { access_token: string }).access_token
          : undefined);
    return decodeJwtIatFromToken(accessToken);
  } catch {
    return undefined;
  }
}

export function requiresLiveSupabaseUser(request: NextRequest): boolean {
  const pathname = request.nextUrl.pathname;
  if (AUTH_CACHE_SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }
  if (pathname === "/api/auth/me" && request.method !== "GET") {
    return true;
  }
  return false;
}

function claimsToSupabaseUser(claims: Record<string, unknown>): SupabaseAuthUser {
  const id = typeof claims.sub === "string" ? claims.sub : "";
  const email = typeof claims.email === "string" ? claims.email : undefined;
  const userMetadata =
    claims.user_metadata && typeof claims.user_metadata === "object"
      ? (claims.user_metadata as Record<string, unknown>)
      : {};
  const appMetadata =
    claims.app_metadata && typeof claims.app_metadata === "object"
      ? (claims.app_metadata as Record<string, unknown>)
      : {};
  const role = typeof claims.role === "string" ? claims.role : undefined;
  const aud = typeof claims.aud === "string" ? claims.aud : "authenticated";
  const phone = typeof claims.phone === "string" ? claims.phone : undefined;
  // Never trust user_metadata.email_verified; only use top-level signed JWT claim.
  const emailConfirmedAt =
    claims.email_verified === true
      ? "verified"
      : undefined;

  return {
    id,
    email,
    phone,
    role,
    aud,
    email_confirmed_at: emailConfirmedAt,
    app_metadata: appMetadata,
    user_metadata: userMetadata,
    created_at: "",
  } as SupabaseAuthUser;
}

export async function verifySupabaseUser(
  request: NextRequest,
  options?: { live?: boolean }
): Promise<SupabaseAuthUser> {
  const dbMode =
    request.cookies.get(DB_MODE_COOKIE)?.value === "demo" ? "demo" : "prod";
  const { url: supabaseUrl, anonKey: supabaseAnonKey } =
    getSupabasePublicConfig(dbMode);

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new ApiError(500, "Supabase authentication is not configured.");
  }

  const useLiveUser = options?.live ?? requiresLiveSupabaseUser(request);
  const bearerToken = extractBearerToken(request);

  if (bearerToken) {
    const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    if (useLiveUser) {
      const { data, error } = await supabase.auth.getUser(bearerToken);
      if (error || !data.user) {
        throw new ApiError(401, "Invalid or expired authentication token.");
      }
      return data.user;
    }

    const { data, error } = await supabase.auth.getClaims(bearerToken);
    if (error || !data?.claims?.sub) {
      throw new ApiError(401, "Invalid or expired authentication token.");
    }
    const claimsUser = claimsToSupabaseUser(data.claims as Record<string, unknown>);
    // Supabase JWTs often omit top-level email_verified; verify live with Supabase Auth
    // rather than trusting user_metadata or falsely rejecting the authorized Google owner.
    if (!claimsUser.email_confirmed_at) {
      const { data: liveData, error: liveErr } = await supabase.auth.getUser(bearerToken);
      if (!liveErr && liveData?.user) {
        return liveData.user;
      }
    }
    return claimsUser;
  }

  // Fallback to Supabase SSR session cookie
  const serverSupabase = await createServerSupabaseClient();
  if (useLiveUser) {
    const { data, error } = await serverSupabase.auth.getUser();
    if (error || !data.user) {
      throw new ApiError(401, "Authentication required.");
    }
    return data.user;
  }

  const { data, error } = await serverSupabase.auth.getClaims();
  if (error || !data?.claims?.sub) {
    throw new ApiError(401, "Authentication required.");
  }
  const claimsUser = claimsToSupabaseUser(data.claims as Record<string, unknown>);
  if (!claimsUser.email_confirmed_at) {
    const { data: liveData, error: liveErr } = await serverSupabase.auth.getUser();
    if (!liveErr && liveData?.user) {
      return liveData.user;
    }
  }
  return claimsUser;
}
