"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";
import { getActiveTenantId } from "@/shared/lib/auth/tenant-context";
import {
  checkFolderPermission,
  getBackupConfig,
  isBackupDue,
  performLocalBackup,
} from "../lib/local-backup";

export function AutoBackupRunner() {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const checkedTenantRef = useRef<string | null>(null);

  useEffect(() => {
    const resolvedTenantId =
      user?.tenantId ||
      getActiveTenantId() ||
      user?.ownCompanyWorkspace?.tenantId ||
      "";

    if (isInitializing || !isAuthenticated || !resolvedTenantId) {
      if (!isAuthenticated) {
        checkedTenantRef.current = null;
      }
      return;
    }

    const roleUpper = user?.role?.toUpperCase() ?? "";
    const canBackup =
      roleUpper === "ADMIN" ||
      roleUpper === "SUPER_ADMIN" ||
      roleUpper === "SUPERADMIN" ||
      user?.isSuperAdmin === true;
    const isDemo = user?.isDemoAccount === true;

    if (!canBackup || isDemo) {
      return;
    }

    const tenantId = resolvedTenantId;
    if (checkedTenantRef.current === tenantId) {
      return;
    }
    checkedTenantRef.current = tenantId;

    let cancelled = false;

    const runAutoBackupCheck = async () => {
      try {
        const config = await getBackupConfig(tenantId);
        if (cancelled || !isBackupDue(config)) {
          return;
        }

        const permission = await checkFolderPermission(tenantId);
        if (cancelled) return;

        const result = await performLocalBackup({
          tenantId,
          mode: "auto",
          destination: "auto",
        });

        if (cancelled) return;

        void queryClient.invalidateQueries({ queryKey: ["local-backup-state", tenantId] });

        if (result.destination === "folder") {
          toast.success("Auto backup saved to your local folder", {
            description: result.fileName,
          });
          return;
        }

        if (permission === "prompt") {
          toast.success("Auto backup saved to Downloads", {
            description: `${result.fileName}. Re-authorize your custom folder to save there directly.`,
            action: {
              label: "Open Backup",
              onClick: () => router.push("/settings?section=backup"),
            },
          });
          return;
        }

        toast.success("Auto backup saved to Downloads", {
          description: result.fileName,
        });
      } catch (err) {
        if (!cancelled) {
          void queryClient.invalidateQueries({ queryKey: ["local-backup-state", tenantId] });
          const message = err instanceof Error ? err.message : "Auto backup failed.";
          toast.error("Auto backup failed", { description: message });
        }
      }
    };

    const timer = window.setTimeout(() => {
      void runAutoBackupCheck();
    }, 2500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isAuthenticated, isInitializing, queryClient, router, user]);

  return null;
}
