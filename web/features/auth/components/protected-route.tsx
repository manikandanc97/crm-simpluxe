"use client";

/**
 * ProtectedRoute
 *
 * Guards dashboard pages. Three phases:
 * 1. isInitializing — show loading screen (auth not yet hydrated)
 * 2. !isAuthenticated — redirect to /login
 * 3. Route not in access.routes — redirect to /unauthorized
 *
 * For Platform Super Admins:
 * - Can ONLY access their explicitly authorized own-company CRM workspace.
 * - Never shows a customer organization selector or falls back to another active tenant.
 * - If no own-company workspace is configured, shows a clear setup-required message.
 * - If the own-company workspace is suspended, shows a clear access-denied message.
 * - Automatically syncs the verified own-company workspace context on direct navigation or refresh.
 */

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Building2, AlertTriangle, RefreshCw } from "lucide-react";
import { useAuth } from "./auth-provider";
import { isRouteAllowed } from "@/shared/lib/auth/rbac";
import AuthLoadingScreen from "./auth-loading-screen";
import { Button } from "@/shared/ui/button";
import {
  clearActiveTenantContext,
  getActiveTenantContext,
  setActiveTenantContext,
  TENANT_ACCESS_ERROR_EVENT,
  TENANT_CONTEXT_CHANGED_EVENT,
  type ActiveTenantContext,
} from "@/shared/lib/auth/tenant-context";

type ProtectedRouteProps = {
  children: React.ReactNode;
};

export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isInitializing, loading, initError, access, user, refreshUser } = useAuth();
  const [activeTenant, setActiveTenant] = useState<ActiveTenantContext | null>(() =>
    getActiveTenantContext()
  );
  const [tenantError, setTenantError] = useState<string | null>(null);
  const [staleRefreshDone, setStaleRefreshDone] = useState(false);
  const attemptedStaleRefreshRef = useRef(false);

  const isSuperAdmin =
    user?.isSuperAdmin === true ||
    user?.role?.toUpperCase() === "SUPER_ADMIN" ||
    user?.role?.toUpperCase() === "SUPER ADMIN";

  const isStaleProfile = Boolean(isSuperAdmin && user && user.ownCompanyWorkspace === undefined);
  const ownCompany = user?.ownCompanyWorkspace ?? null;

  useEffect(() => {
    if (!isStaleProfile) {
      attemptedStaleRefreshRef.current = false;
      return;
    }
    if (!isInitializing && !loading && !attemptedStaleRefreshRef.current) {
      attemptedStaleRefreshRef.current = true;
      void refreshUser().finally(() => {
        setStaleRefreshDone(true);
      });
    }
  }, [isInitializing, isStaleProfile, loading, refreshUser]);

  useEffect(() => {
    const syncTenantContext = () => {
      setActiveTenant(getActiveTenantContext());
      setTenantError(null);
    };
    const handleTenantAccessError = (event: Event) => {
      const customEvent = event as CustomEvent<{ message?: string }>;
      clearActiveTenantContext();
      setActiveTenant(null);
      setTenantError(
        customEvent.detail?.message ||
          "Your own-company CRM workspace is unavailable or suspended."
      );
    };

    window.addEventListener(TENANT_CONTEXT_CHANGED_EVENT, syncTenantContext);
    window.addEventListener(TENANT_ACCESS_ERROR_EVENT, handleTenantAccessError);
    return () => {
      window.removeEventListener(TENANT_CONTEXT_CHANGED_EVENT, syncTenantContext);
      window.removeEventListener(TENANT_ACCESS_ERROR_EVENT, handleTenantAccessError);
    };
  }, []);

  useEffect(() => {
    if (isInitializing || initError) return;

    if (!isAuthenticated) {
      if (typeof window !== "undefined") {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Intentional hard redirect when unauthenticated to prevent stale protected state flash
        window.location.href = "/login";
      } else {
        router.replace("/login");
      }
      return;
    }

    if (
      isSuperAdmin &&
      ownCompany &&
      ownCompany.status !== "SUSPENDED" &&
      !tenantError &&
      activeTenant?.id !== ownCompany.tenantId
    ) {
      setActiveTenantContext({
        id: ownCompany.tenantId,
        name: ownCompany.companyName,
      });
      return;
    }

    if (!isSuperAdmin && !isRouteAllowed(pathname, access.routes)) {
      router.replace("/unauthorized");
    }
  }, [
    access.routes,
    activeTenant?.id,
    initError,
    isAuthenticated,
    isInitializing,
    isSuperAdmin,
    ownCompany,
    pathname,
    router,
    tenantError,
  ]);

  if (isInitializing || loading || initError || (isAuthenticated && !user) || !isAuthenticated) {
    return <AuthLoadingScreen />;
  }

  if (isSuperAdmin) {
    if (isStaleProfile && !staleRefreshDone) {
      return <AuthLoadingScreen />;
    }

    if (isStaleProfile) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-background p-6">
          <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 shadow-lg space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Workspace Profile Refresh Required
                </h2>
                <p className="text-sm text-muted-foreground">
                  Your session profile is missing own-company workspace metadata. Refresh your profile or return to Super Admin.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button className="w-full sm:flex-1" onClick={() => void refreshUser()}>
                <RefreshCw className="w-4 h-4" />
                Refresh Profile
              </Button>
            </div>
          </div>
        </div>
      );
    }

    if (!ownCompany) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-background p-6">
          <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 shadow-lg space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500 shrink-0">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Own-Company CRM Setup Required
                </h2>
                <p className="text-sm text-muted-foreground">
                  No authorized own-company CRM workspace is configured for your Super Admin account. Provision or restore your own-company membership before accessing Tenant CRM.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button className="w-full sm:flex-1" onClick={() => void refreshUser()}>
                <RefreshCw className="w-4 h-4" />
                Refresh Profile
              </Button>
            </div>
          </div>
        </div>
      );
    }

    if (ownCompany.status === "SUSPENDED" || tenantError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-background p-6">
          <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 shadow-lg space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-destructive/10 text-destructive shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Own-Company Workspace Access Denied
                </h2>
                <p className="text-sm text-muted-foreground">
                  {tenantError ||
                    "Your own-company CRM workspace is currently suspended. Reactivate it in Organizations or contact platform support."}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button
                className="w-full sm:flex-1"
                onClick={() => {
                  setTenantError(null);
                  void refreshUser();
                }}
              >
                <RefreshCw className="w-4 h-4" />
                Retry
              </Button>
            </div>
          </div>
        </div>
      );
    }

    if (activeTenant?.id !== ownCompany.tenantId) {
      return <AuthLoadingScreen />;
    }
  }

  if (!isSuperAdmin && !isRouteAllowed(pathname, access.routes)) {
    return <AuthLoadingScreen />;
  }

  return <>{children}</>;
}
