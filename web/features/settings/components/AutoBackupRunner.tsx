"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  checkFolderPermission,
  getBackupConfig,
  isBackupDue,
  performLocalBackup,
} from "../lib/local-backup";

const REMINDER_KEY_PREFIX = "simpluxe:backup-reminder:";

export function AutoBackupRunner() {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const router = useRouter();
  const checkedTenantRef = useRef<string | null>(null);

  useEffect(() => {
    if (isInitializing || !isAuthenticated || !user?.tenantId) {
      if (!isAuthenticated) {
        checkedTenantRef.current = null;
      }
      return;
    }

    const roleUpper = user.role?.toUpperCase() ?? "";
    const canBackup =
      roleUpper === "ADMIN" ||
      roleUpper === "SUPER_ADMIN" ||
      roleUpper === "SUPERADMIN" ||
      user.isSuperAdmin === true;
    const isDemo = user.isDemoAccount === true;

    if (!canBackup || isDemo) {
      return;
    }

    const tenantId = user.tenantId;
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

        if (permission === "granted") {
          const result = await performLocalBackup({
            tenantId,
            mode: "auto",
            destination: "folder",
          });
          if (!cancelled) {
            toast.success("Auto backup saved to your local folder", {
              description: result.fileName,
            });
          }
          return;
        }

        const reminderKey = `${REMINDER_KEY_PREFIX}${tenantId}:${new Date().toISOString().slice(0, 10)}`;
        if (typeof window !== "undefined" && window.sessionStorage.getItem(reminderKey)) {
          return;
        }
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem(reminderKey, "1");
        }

        toast.info("Scheduled backup is due", {
          description:
            permission === "prompt"
              ? "Re-authorize your local backup folder to save automatically."
              : "Open Backup & Data settings to save a backup to your PC.",
          action: {
            label: "Open Backup",
            onClick: () => router.push("/settings?section=backup"),
          },
        });
      } catch (err) {
        if (!cancelled) {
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
  }, [isAuthenticated, isInitializing, router, user]);

  return null;
}
