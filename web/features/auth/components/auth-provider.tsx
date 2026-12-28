"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useRef } from "react";
import type React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { fetchCurrentUser, loginUser, logoutUser as clearSessionToken } from "@/shared/lib/api/auth";
import { clearCachedAccessToken, setCachedAccessToken } from "@/shared/lib/api/client";
import { createClient } from "@/lib/supabase/client";
import { 
  defaultRoleAccess, 
  normalizeRole, 
  type RoleAccess, 
  CRM_ROLES, 
  roleRouteConfig,
  getRolePermissions,
  hasModuleAccess,
  normalizeToModuleTitle,
  navLibrary,
} from "@/shared/lib/auth/rbac";
import { useCRMStore } from "@/shared/store/useCRMStore";
import {
  clearActiveTenantContext,
  type OwnCompanyWorkspaceInfo,
} from "@/shared/lib/auth/tenant-context";

 
const _STORAGE_TOKEN_KEY = "simpluxe_token";
 
const _STORAGE_USER_KEY = "simpluxe_user";

type AuthUser = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  roleName?: string;
  displayName?: string;
  avatar?: string | null;
  status?: string;
  tenantId?: string | null;
  companyName?: string;
  companyLogo?: string | null;
  permissions?: string[];
  routes?: string[];
  dashboardWidgets?: string[];
  analyticsVisibility?: RoleAccess["analyticsVisibility"];
  description?: string;
  isSuperAdmin?: boolean;
  isDemoAccount?: boolean;
  canManageDemoAccount?: boolean;
  isOrgOwner?: boolean;
  isOrgAdmin?: boolean;
  ownCompanyWorkspace?: OwnCompanyWorkspaceInfo | null;
};

export type AuthInitStage =
  | "connecting"
  | "restoring"
  | "loading_data"
  | "preparing"
  | "ready";

type AuthStatus = "initializing" | "authenticated" | "unauthenticated";

export type AuthContextState = {
  user: AuthUser | null;
  access: RoleAccess;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  isInitializing: boolean;
  isHydrated: boolean;
  initStage: AuthInitStage;
  initError: string | null;
  login: (email: string, password: string, staySignedIn?: boolean) => Promise<AuthUser | null | void>;
  logout: () => void;
  refreshUser: () => Promise<AuthUser | null>;
  retryInit: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
};

const AuthContext = createContext<AuthContextState | null>(null);
const AuthInitStageContext = createContext<AuthInitStage>("connecting");

export function useAuthInitStage(): AuthInitStage {
  return useContext(AuthInitStageContext);
}

const WIDGETS_BY_ROLE: Record<string, string[]> = {
  [CRM_ROLES.SUPER_ADMIN]: [
    // Org-wide KPI cards
    "revenue", "newLeads", "activeDeals", "winRate",
    // Widgets
    "salesChart", "upcomingMeetings", "hotLeads", "teamPerformance",
    "leadFunnel", "revenueTracker", "recentActivities", "pendingFollowups",
    "calendarWidget", "revenueChart", "revenueTarget",
    "recentCustomers", "financialOverview", "projectStatus", "upcomingCollections",
  ],
  [CRM_ROLES.ADMIN]: [
    // Org-wide KPI cards
    "revenue", "newLeads", "activeDeals", "winRate",
    // Widgets
    "salesChart", "upcomingMeetings", "hotLeads", "teamPerformance",
    "leadFunnel", "revenueTracker", "recentActivities", "pendingFollowups",
    "calendarWidget", "revenueChart", "revenueTarget",
    "recentCustomers", "financialOverview", "projectStatus", "upcomingCollections",
  ],
  [CRM_ROLES.MANAGER]: [
    // Team-scoped KPI cards (org-wide metrics visible to managers)
    "revenue", "newLeads", "activeDeals", "winRate",
    // Widgets
    "salesChart", "upcomingMeetings", "hotLeads", "teamPerformance",
    "leadFunnel", "recentActivities", "pendingFollowups", "calendarWidget",
    "revenueChart", "revenueTarget", "financialOverview", "projectStatus", "upcomingCollections",
  ],
  [CRM_ROLES.SALES]: [
    // Own KPI cards
    "revenue", "activeDeals", "winRate",
    // Widgets
    "salesChart", "upcomingMeetings", "hotLeads", "leadFunnel",
    "recentActivities", "pendingFollowups", "calendarWidget",
  ],
  [CRM_ROLES.SUPPORT]: [
    "upcomingMeetings", "recentActivities", "pendingFollowups", "calendarWidget",
  ],
  // Employee: personal widgets only — no org-wide KPI cards
  [CRM_ROLES.EMPLOYEE]: [
    "myTasks", "myMeetings", "myLeads", "myDeals", "myActivities",
    "upcomingMeetings", "pendingFollowups", "calendarWidget",
  ],
};

function buildAccess(user: AuthUser | null): RoleAccess {
  if (!user) {
    return defaultRoleAccess;
  }

  const roleKey = normalizeRole(user.role);
  const isSuperAdmin = roleKey === CRM_ROLES.SUPER_ADMIN || user.isSuperAdmin === true;

  const allowedRoutes = isSuperAdmin
    ? ["*", ...(roleRouteConfig[CRM_ROLES.SUPER_ADMIN] || [])]
    : roleRouteConfig[roleKey]
    ? [...roleRouteConfig[roleKey]]
    : ["/"];

  const resolvedPermissions = isSuperAdmin
    ? ["*"]
    : user.permissions && user.permissions.length > 0 
    ? user.permissions 
    : getRolePermissions(roleKey);

  // Ensure all permitted module routes are dynamically authorized
  for (const perm of resolvedPermissions) {
    const title = normalizeToModuleTitle(perm);
    if (title) {
      const navItem = Object.values(navLibrary).find((n) => n.title === title);
      if (navItem?.href && !allowedRoutes.includes(navItem.href)) {
        allowedRoutes.push(navItem.href);
      }
    }
  }

  return {
    roleName:
      user.roleName ||
      roleKey
        .split("_")
        .map((value) => value.charAt(0).toUpperCase() + value.slice(1))
        .join(" "),
    description: user.description || defaultRoleAccess.description,
    permissions: resolvedPermissions,
    routes: allowedRoutes,
    dashboardWidgets: WIDGETS_BY_ROLE[roleKey] || WIDGETS_BY_ROLE[CRM_ROLES.EMPLOYEE],
    analyticsVisibility: user.analyticsVisibility || "self",
  };
}

function hasSupabaseAuthCookie(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const cookies = document.cookie.split(";").map((c) => c.trim());
    return cookies.some(
      (c) => /^sb-[^=]+-auth-token=/.test(c) || /^sb-[^=]+-auth-token\.\d+=/.test(c)
    );
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>("initializing");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [initStage, setInitStage] = useState<AuthInitStage>("connecting");
  const [initError, setInitError] = useState<string | null>(null);
  // Guard: prevents refreshUser() from running during/after an explicit logout.
  // Without this, a stale getSession() result during signOut can restore auth state.
  const isLoggingOut = useRef(false);
  const hasFetched = useRef(false);
  const hasHandledAuthToast = useRef(false);

  // Surface one-time success toasts after full-page OAuth login or logout redirects
  useEffect(() => {
    if (typeof window === "undefined" || hasHandledAuthToast.current) return;
    const url = new URL(window.location.href);
    const loginStatus = url.searchParams.get("login");
    const logoutStatus = url.searchParams.get("logout");

    if (loginStatus === "success") {
      hasHandledAuthToast.current = true;
      toast.success("Signed in successfully.", { id: "auth-login-success" });
      url.searchParams.delete("login");
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    } else if (logoutStatus === "success") {
      hasHandledAuthToast.current = true;
      toast.success("Signed out successfully.", { id: "auth-logout-success" });
      url.searchParams.delete("logout");
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  /**
   * cleanupAuthState — clears all React auth state without calling signOut().
   * Used by the SIGNED_OUT event handler to avoid a feedback loop:
   *   logout() → clearSessionToken() → signOut() → SIGNED_OUT → logout() → ...
   */
  const cleanupAuthState = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("has_session");
      localStorage.removeItem("simpluxe_remember_me");
      localStorage.removeItem("clixpro_remember_me");
      sessionStorage.removeItem("simpluxe_session_active");
      sessionStorage.removeItem("clixpro_session_active");

      // Defense-in-depth: remove any body-level styles that Radix dialogs may have
      // leaked if they were unmounted during the auth state transition without
      // proper cleanup (e.g., AlertDialog was open when ProtectedRoute unmounted
      // the dashboard tree). These inline styles block interactions on /login.
      document.body.style.removeProperty("pointer-events");
      document.body.style.removeProperty("overflow");
    }
    clearCachedAccessToken();
    clearActiveTenantContext();
    setUser(null);
    setStatus("unauthenticated");
    setInitStage("connecting");
    setInitError(null);
    setLoading(false);           // Prevent stuck loading state after logout
    setIsHydrated(true);         // Keep hydrated so login page renders immediately (not initializing)
    hasFetched.current = false;  // Allow SIGNED_IN event to re-run refreshUser on next login
    void queryClient.cancelQueries();
    queryClient.clear();
    useCRMStore.getState().reset();
  }, [queryClient]);

  const logout = useCallback(async () => {
    if (isLoggingOut.current) return; // prevent re-entrant calls
    isLoggingOut.current = true;

    clearCachedAccessToken();

    // Clear cookies & sign out Supabase BEFORE updating React auth state
    // so ProtectedRoute's redirect to /login does not race with proxy.ts
    // seeing stale Supabase cookies and redirecting back to /dashboard.
    try {
      await clearSessionToken(); // hits /api/auth/logout, clears cookies & signs out Supabase
    } catch (error) {
      console.error("Logout API failed", error);
    } finally {
      cleanupAuthState();
      isLoggingOut.current = false;
    }
  }, [cleanupAuthState]);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    // Do not run if a logout is in progress.
    // Without this guard, getSession() can return a stale Supabase session
    // (not yet invalidated in client cache) and restore has_session / auth state
    // in the middle of a signOut flow.
    if (isLoggingOut.current) return null;

    try {
      setInitError(null);
      setInitStage("connecting");

      let hasSessionLocal = typeof window !== "undefined" ? localStorage.getItem("has_session") : null;
      const isRemembered =
        typeof window !== "undefined" &&
        (localStorage.getItem("simpluxe_remember_me") === "1" ||
          localStorage.getItem("clixpro_remember_me") === "1");
      const hasAuthCookie = hasSupabaseAuthCookie();

      const resolveSupabaseSession = async () => {
        const sessionResult = await Promise.race([
          createClient().auth.getSession(),
          new Promise<{ data: { session: null } }>((resolve) =>
            setTimeout(() => resolve({ data: { session: null } }), 5000)
          ),
        ]);
        return sessionResult.data.session;
      };

      let session: { access_token?: string } | null = null;
      let currentUser: AuthUser | null = null;

      if (hasAuthCookie) {
        // Fast path: auth cookie is present, call /api/auth/me immediately without
        // blocking on Supabase getSession() (which can stall up to 5s on cold start).
        setLoading(true);
        setInitStage("loading_data");
        currentUser = await fetchCurrentUser({ skipExpiryRedirect: true });

        if (isLoggingOut.current) return null;

        // Expired-token safety: if the cookie token returned 401, fall back once
        // to getSession() so a valid refresh token can renew it, then retry once.
        if (!currentUser) {
          session = await resolveSupabaseSession();
          if (isLoggingOut.current) return null;

          if (session?.access_token) {
            setCachedAccessToken(session.access_token);
            if (isRemembered && typeof window !== "undefined") {
              localStorage.setItem("has_session", "1");
            }
            hasSessionLocal = "1";
            currentUser = await fetchCurrentUser();
            if (isLoggingOut.current) return null;
          }
        }
      } else {
        // Fallback path: no auth cookie present, check Supabase session as before.
        session = await resolveSupabaseSession();
        if (session && !isLoggingOut.current) {
          if (session.access_token) {
            setCachedAccessToken(session.access_token);
          }
          if (isRemembered && typeof window !== "undefined") {
            localStorage.setItem("has_session", "1");
          }
          hasSessionLocal = "1";
        }

        if (typeof window !== "undefined" && !session && !hasSessionLocal) {
          setStatus("unauthenticated");
          return null;
        }

        // Double-check logout guard after the async getSession() call
        if (isLoggingOut.current) return null;

        setLoading(true);
        setInitStage("loading_data");
        currentUser = await fetchCurrentUser();

        // Final guard: if logout happened while fetchCurrentUser was in flight, discard result
        if (isLoggingOut.current) return null;
      }

      if (!currentUser) {
        clearCachedAccessToken();
        if (session) {
          // Backend rejected the active Supabase session (401); clear cookies so
          // proxy.ts on /login does not bounce back to /dashboard.
          await clearSessionToken();
        } else if (typeof window !== "undefined") {
          localStorage.removeItem("has_session");
        }
        setStatus("unauthenticated");
        return null;
      }
      setUser((prevUser) => {
        if (prevUser?.id && prevUser.id !== currentUser.id) {
          clearActiveTenantContext();
          void queryClient.cancelQueries();
          queryClient.clear();
          useCRMStore.getState().reset();
        }
        return currentUser;
      });
      setStatus("authenticated");
      setInitStage("ready");
      return currentUser;
     
    } catch (error: unknown) {
      const errWithStatus = error as { status?: number; code?: string; message?: string };
      if (errWithStatus?.status === 403 || errWithStatus?.status === 503) {
        clearCachedAccessToken();
        await clearSessionToken().catch(() => {});
        cleanupAuthState();
        if (typeof window !== "undefined" && window.location.pathname !== "/login") {
          const msg = encodeURIComponent(
            errWithStatus.message || "Access denied. This account is not authorized."
          );
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Clear unauthorized session and return to login with error message
          window.location.href = `/login?error=${msg}`;
        }
        return null;
      }
      console.warn("Auth initialization issue:", error);
      if (typeof window !== "undefined") localStorage.removeItem("has_session");
      setInitError(error instanceof Error ? error.message : "Failed to restore session");
      setStatus("unauthenticated");
      return null;
    } finally {
      setLoading(false);
    }
  }, [cleanupAuthState, queryClient]);

  const retryInit = useCallback(async () => {
    hasFetched.current = true;
    setInitError(null);
    setStatus("initializing");
    setInitStage("connecting");
    await refreshUser().finally(() => setIsHydrated(true));
  }, [refreshUser]);



  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;
     
    refreshUser().finally(() => setIsHydrated(true));
  }, [refreshUser]);

  useEffect(() => {
    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        // Use cleanupAuthState (not logout) to avoid the feedback loop:
        //   logout() → clearSessionToken() → signOut() → SIGNED_OUT → logout() → ...
        // Supabase has already signed out at this point; we only need to clean React state.
        cleanupAuthState();
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        // Only run refreshUser if:
        // 1. We haven't fetched yet (e.g. OAuth redirect, page reload with existing session)
        // 2. We're not currently logging out
        // The login() function sets hasFetched.current = true before calling signInWithPassword,
        // so this branch is skipped during the normal email/password login flow — preventing
        // a duplicate fetchCurrentUser race with login()'s own setUser() call.
        if (!hasFetched.current && !isLoggingOut.current && session) {
          hasFetched.current = true;
          refreshUser().finally(() => setIsHydrated(true));
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [cleanupAuthState, refreshUser]);

  const login = useCallback(async (email: string, password: string, rememberMe?: boolean) => {
    try {
      setLoading(true);
      setInitError(null);
      setInitStage("connecting");
      // Mark as fetched BEFORE calling signInWithPassword.
      // This prevents the onAuthStateChange(SIGNED_IN) handler from running a competing
      // refreshUser() at the same time as login()'s own fetchCurrentUser call.
      hasFetched.current = true;
      const response = await loginUser({ email, password, rememberMe });

      // Clear previous user's cache BEFORE marking authenticated so newly mounted
      // queries for the incoming user are not wiped mid-flight.
      clearActiveTenantContext();
      queryClient.clear();

      setUser(response.data.user);
      setStatus("authenticated");
      setInitStage("ready");
      setInitError(null);
      setIsHydrated(true);
      if (typeof window !== "undefined") {
        localStorage.setItem("has_session", "1");
      }

      return response.data.user;
    } catch (error: unknown) {
      // If login fails, reset hasFetched so a retry can proceed cleanly
      hasFetched.current = false;
      throw error;
    } finally {
      setLoading(false);
    }
  }, [queryClient]);


  const access = useMemo<RoleAccess>(() => {
    return buildAccess(user);
  }, [user]);

  const hasPermission = useCallback((permission: string) => {
    if (!user) return false;
    const roleKey = normalizeRole(user.role);
    if (roleKey === CRM_ROLES.SUPER_ADMIN || roleKey === CRM_ROLES.ADMIN || user.isSuperAdmin === true) return true;
    if (access.permissions.includes(permission)) return true;
    return hasModuleAccess(permission, access.permissions, user.role);
  }, [user, access.permissions]);

  const value = useMemo<AuthContextState>(() => {
    return {
      user,
      access,
      token: null, // Token is no longer exposed to frontend
      loading: loading || status === "initializing",
      isAuthenticated: status === "authenticated",
      isInitializing: status === "initializing",
      isHydrated,
      initStage: status === "authenticated" ? "ready" : "connecting",
      initError,
      login,
      logout,
      refreshUser,
      retryInit,
      hasPermission,
    };
  }, [status, user, access, login, logout, refreshUser, retryInit, loading, isHydrated, initError, hasPermission]);

  return (
    <AuthContext.Provider value={value}>
      <AuthInitStageContext.Provider value={initStage}>
        {children}
      </AuthInitStageContext.Provider>
    </AuthContext.Provider>
  );

}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
