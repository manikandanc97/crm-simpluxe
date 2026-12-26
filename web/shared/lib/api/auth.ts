import client, { setCachedAccessToken } from "./client";
import { createClient } from "@/lib/supabase/client";
import { isApprovedAuthOrigin, sanitizeRedirectPath } from "@/shared/lib/auth/redirect";
import type { OwnCompanyWorkspaceInfo } from "@/shared/lib/auth/tenant-context";

interface LoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
  staySignedIn?: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string | null;
  role: string;
  roleName?: string;
  description?: string;
  tenantId?: string | null;
  companyName?: string;
  companyLogo?: string | null;
  brandPrimaryColor?: string | null;
  permissions?: string[];
  routes?: string[];
  dashboardWidgets?: string[];
  analyticsVisibility?: "full" | "team" | "self" | "limited" | "hr";
  isSuperAdmin?: boolean;
  canManageDemoAccount?: boolean;
  isOrgOwner?: boolean;
  isOrgAdmin?: boolean;
  ownCompanyWorkspace?: OwnCompanyWorkspaceInfo | null;
}

interface AuthResponse {
  success: boolean;
  message?: string;
  data: {
    user: AuthUser | null;
  };
}

export const loginUser = async (data: LoginPayload) => {
  const rememberMe = Boolean(data.rememberMe ?? data.staySignedIn);

  // Set the persistence flag before establishing the session
  if (typeof window !== "undefined") {
    localStorage.setItem("has_session", "1");
    sessionStorage.setItem("simpluxe_session_active", "1");
    sessionStorage.removeItem("clixpro_session_active");
    if (rememberMe) {
      localStorage.setItem("simpluxe_remember_me", "1");
    } else {
      localStorage.removeItem("simpluxe_remember_me");
    }
    localStorage.removeItem("clixpro_remember_me");
  }

  // 1. Authenticate server-side so demo usernames resolve securely without exposing internal
  //    Supabase email identities, rate limiting is enforced, and SSR session cookies are set.
  let accessToken: string | null = null;
  try {
    const loginResponse = await client.post<{
      success?: boolean;
      ok?: boolean;
      demo?: boolean;
      accessToken?: string;
    }>('/auth/login', {
      identifier: data.email,
      email: data.email,
      password: data.password,
      rememberMe,
    });
    accessToken = loginResponse.data?.accessToken || null;
  } catch (loginErr: unknown) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("simpluxe_remember_me");
      localStorage.removeItem("clixpro_remember_me");
      localStorage.removeItem("has_session");
      sessionStorage.removeItem("simpluxe_session_active");
      sessionStorage.removeItem("clixpro_session_active");
    }
    const err = loginErr as {
      response?: { status?: number; data?: { message?: string } };
      message?: string;
    };
    const status = err?.response?.status;
    throw new Error(
      err?.response?.data?.message ||
        (status === 429
          ? 'Too many login attempts. Please wait a few minutes before trying again.'
          : status === 401
          ? 'Invalid email or password.'
          : status === 503
          ? 'Owner authentication is not configured.'
          : status === 403
          ? 'Email and password login is disabled for production accounts. Please use Continue with Google.'
          : err?.message || 'Unable to sign in. Please try again.')
    );
  }

  if (accessToken) {
    setCachedAccessToken(accessToken);
  }

  // Fetch current user details to return the expected AuthResponse format
  try {
    const meResponse = await client.get<AuthResponse>("/auth/me");
    if (meResponse.data?.data?.user?.isSuperAdmin) {
      await logoutUser();
      throw new Error("Owner accounts must sign in using Continue with Google.");
    }
    return meResponse.data;
  } catch (meError: unknown) {
    const err = meError as { response?: { status?: number; data?: { message?: string } } };
    if (err?.response?.status === 403 || err?.response?.status === 503) {
      await logoutUser();
      throw new Error(
        err.response?.data?.message ||
          "This account is not authorized to access Simpluxe CRM."
      );
    }
    throw meError;
  }
};

export interface FetchCurrentUserOptions {
  skipExpiryRedirect?: boolean;
  fresh?: boolean;
}

export const fetchCurrentUser = async (
  options?: FetchCurrentUserOptions
): Promise<AuthUser | null> => {
  try {
    const headers: Record<string, string> = {};
    if (options?.skipExpiryRedirect) {
      headers["X-Skip-Auth-Redirect"] = "1";
    }
    if (options?.fresh) {
      headers["X-Auth-Refresh"] = "1";
    }
    const fetchPromise = client.get<AuthResponse>(
      "/auth/me",
      Object.keys(headers).length > 0 ? { headers } : undefined
    );
    const timeoutPromise = new Promise<never>((_, reject) => 
      setTimeout(() => reject(new Error("Request timed out")), 15000)
    );
    
    const response = await Promise.race([fetchPromise, timeoutPromise]);
    
    if (!response.data?.success) {
      throw new Error(response.data?.message || "Failed to load user profile");
    }
    return response.data.data.user;
  } catch (error: unknown) {
    const err = error as {
      response?: { status?: number; data?: { code?: unknown; message?: unknown; error?: unknown } };
    };
    const status = err.response?.status;
    if (status === 403 || status === 503) {
      const code = err.response?.data?.code;
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        "This account is not authorized to access Simpluxe CRM.";
      const authErr = new Error(String(msg));
      (authErr as Error & { code?: string; status?: number }).code =
        typeof code === "string" ? code : "UNAUTHORIZED_ACCOUNT";
      (authErr as Error & { code?: string; status?: number }).status = status;
      throw authErr;
    }
    if (status === 401) {
      return null;
    }
    throw error instanceof Error
      ? error
      : new Error("Failed to restore session");
  }
};

export const logoutUser = async () => {
  if (typeof window !== "undefined") {
    localStorage.removeItem("has_session");
    localStorage.removeItem("simpluxe_remember_me");
    localStorage.removeItem("clixpro_remember_me");
    sessionStorage.removeItem("simpluxe_session_active");
    sessionStorage.removeItem("clixpro_session_active");
  }
  if (typeof document !== "undefined") {
    const cookies = document.cookie.split(";");
    for (const cookie of cookies) {
      const eqPos = cookie.indexOf("=");
      const name = eqPos > -1 ? cookie.slice(0, eqPos).trim() : cookie.trim();
      if (name) {
        document.cookie = `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT; Max-Age=0; SameSite=Lax`;
      }
    }
  }
  try {
    await client.post('/auth/logout', {});
  } catch {
    // Ignore server logout errors if token already invalidated
  }
  try {
    const supabase = createClient();
    await Promise.race([
      supabase.auth.signOut(),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    // Ignore supabase signOut network issues
  }
};

export const updateProfile = async (data: Record<string, unknown>) => {
  const response = await client.patch<AuthResponse>("/auth/me", data);
  return response.data;
};

export const uploadUserAvatar = async (
  file: File | { fileData: string; fileName?: string }
) => {
  if (file instanceof File) {
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });

    const response = await client.post<{
      success: boolean;
      data: {
        success: boolean;
        avatar: string;
        user: AuthUser;
      };
    }>("/auth/avatar", {
      fileData: base64Data,
      fileName: file.name,
    });
    return response.data?.data;
  }

  const response = await client.post<{
    success: boolean;
    data: {
      success: boolean;
      avatar: string;
      user: AuthUser;
    };
  }>("/auth/avatar", file);
  return response.data?.data;
};

/**
 * Helper to get environment-aware auth redirect URL.
 * Local: http://localhost:3000/api/auth/callback
 * Production: https://Simpluxe CRM.vercel.app/api/auth/callback
 */
export const getAuthRedirectUrl = (path: string = "/api/auth/callback"): string => {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${cleanPath}`;
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000";

  return `${baseUrl.replace(/\/$/, "")}${cleanPath}`;
};

export interface GoogleSignInOptions {
  next?: string;
  rememberMe?: boolean;
}

/**
 * Initiates Google OAuth using a standard same-tab PKCE redirect flow.
 * The browser navigates to Google via Supabase Auth and returns to /api/auth/callback.
 */
export const signInWithGoogle = async (
  options?: GoogleSignInOptions
): Promise<{ success: boolean; redirected?: boolean }> => {
  if (typeof window === "undefined") {
    return { success: false };
  }

  const currentOrigin = window.location?.origin;
  if (!isApprovedAuthOrigin(currentOrigin)) {
    throw new Error(
      `Google sign-in must be initiated from an approved origin such as http://localhost:3000 (current origin: ${currentOrigin || "unknown"}).`
    );
  }

  // Persist "Remember me" preference before starting OAuth so client & server
  // cookie handlers apply the matching session/persistent lifetime on callback.
  if (typeof options?.rememberMe === "boolean") {
    if (options.rememberMe) {
      localStorage.setItem("simpluxe_remember_me", "1");
    } else {
      localStorage.removeItem("simpluxe_remember_me");
    }
    localStorage.removeItem("clixpro_remember_me");
  }

  const nextPath = sanitizeRedirectPath(options?.next, "");
  const callbackPath = nextPath
    ? `/api/auth/callback?next=${encodeURIComponent(nextPath)}`
    : "/api/auth/callback";
  const callbackUrl = getAuthRedirectUrl(callbackPath);

  // Owner Google OAuth always targets the primary Supabase project (matching
  // /api/auth/callback), preventing a stale simpluxe_db_mode=demo cookie from
  // redirecting OAuth to the demo project. Local dev remains pinned to demo by
  // getEffectiveTargetMode().
  const supabase = createClient("prod");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl,
    },
  });

  if (error) {
    localStorage.removeItem("has_session");
    throw new Error(error.message);
  }

  if (!data?.url) {
    throw new Error("Failed to initialize Google authentication.");
  }

  // Fallback in case the Supabase client didn't trigger navigation automatically
  if (window.location.href !== data.url) {
    window.location.assign(data.url);
  }

  return { success: true, redirected: true };
};
