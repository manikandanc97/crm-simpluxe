"use client";

import { Suspense, type ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { Button } from "@/shared/ui/button";
import { CRM_ROLES } from "@/shared/lib/auth/rbac/roles";
import type { DashboardWidgetId } from "./DashboardLayout";
import { DashboardWidgetPlaceholder } from "./DashboardWidgetPlaceholder";

interface DashboardWidgetWrapperProps {
  id: DashboardWidgetId;
  title: string;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  children: ReactNode;
}

export function DashboardWidgetWrapper({
  id,
  title,
  isLoading,
  isError,
  onRetry,
  children,
}: DashboardWidgetWrapperProps) {
  const { access, user } = useAuth();
  const isAdmin =
    user?.role === CRM_ROLES.SUPER_ADMIN ||
    user?.isSuperAdmin === true ||
    user?.role === CRM_ROLES.ADMIN ||
    access.roleName === "Super Admin" ||
    access.roleName === "Admin";

  if (!isAdmin && !access.dashboardWidgets.includes(id)) {
    return null;
  }

  const placeholder = <DashboardWidgetPlaceholder id={id} />;

  return (
    <div className="min-h-[200px] w-full min-w-0" aria-busy={isLoading || undefined}>
      {isLoading ? (
        placeholder
      ) : isError ? (
        <div className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-xl border border-destructive/20 bg-destructive/5 p-8 text-center">
          <AlertCircle className="mb-3 size-8 text-destructive opacity-50" />
          <h4 className="mb-1 text-sm font-bold text-foreground">{title} Failed</h4>
          <p className="mb-4 max-w-[200px] text-xs text-muted-foreground">We couldn&apos;t load this widget&apos;s data.</p>
          {onRetry && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="h-8 gap-2 rounded-xl border-destructive/20 text-xs font-bold hover:bg-destructive/10 active:bg-destructive/15"
            >
              <RefreshCw className="size-3" />
              Retry
            </Button>
          )}
        </div>
      ) : (
        <Suspense fallback={placeholder}>{children}</Suspense>
      )}
    </div>
  );
}
