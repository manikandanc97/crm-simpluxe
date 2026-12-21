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

  // 1. Enforce backend rate limit pre-check
  try {
    await client.post('/auth/login', { email: data.email, rememberMe });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (rateLimitErr: any) {
    if (rateLimitErr?.response?.status === 429) {
      throw new Error(
        rateLimitErr.response.data?.message ||
          'Too many login attempts. Please wait a few minutes before trying again.'
      );
    }
    // For network connectivity errors to backend API, allow fallback to proceed
  }

  const supabase = createClient();
  const { data: authData, error } = await supabase.auth.signInWithPassword({
    email: data.email,
    password: data.password,
  });

  if (error) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("simpluxe_remember_me");
      localStorage.removeItem("clixpro_remember_me");
      localStorage.removeItem("has_session");
      sessionStorage.removeItem("simpluxe_session_active");
      sessionStorage.removeItem("clixpro_session_active");
    }
    throw new Error(error.message);
  }

  if (authData?.session?.access_token) {
    setCachedAccessToken(authData.session.access_token);
  }

  // Fetch current user details to return the expected AuthResponse format
  try {
    const meResponse = await client.get<AuthResponse>("/auth/me");
    return meResponse.data;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (meError: any) {
    const isNeedsOnboarding =
      meError.response?.status === 403 &&
      (meError.response?.data?.message === "NEEDS_ONBOARDING" ||
        meError.response?.data?.error === "NEEDS_ONBOARDING" ||
        meError.response?.data === "NEEDS_ONBOARDING");
    if (isNeedsOnboarding) {
      throw new Error("NEEDS_ONBOARDING");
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (error: any) {
    const isInvitationRequired =
      error.response?.status === 403 &&
      (error.response?.data?.message === "INVITATION_REQUIRED" ||
        error.response?.data?.error === "INVITATION_REQUIRED");
    if (isInvitationRequired) {
      throw new Error("INVITATION_REQUIRED");
    }
    const isNeedsOnboarding =
      error.response?.status === 403 &&
      (error.response?.data?.message === "NEEDS_ONBOARDING" ||
        error.response?.data?.error === "NEEDS_ONBOARDING" ||
        error.response?.data === "NEEDS_ONBOARDING");
    if (isNeedsOnboarding) {
      throw new Error("NEEDS_ONBOARDING");
    }
    if (error.response?.status === 401) {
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
 * Production: https://clixprocrm.vercel.app/api/auth/callback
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

  const supabase = createClient();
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

export const deleteAccount = async (confirmation: { confirm1: string; confirm2: string }) => {
  const response = await client.delete<{ success: boolean; message: string }>("/auth/account", {
    data: confirmation,
  });
  return response.data;
};
