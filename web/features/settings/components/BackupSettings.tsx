"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Clock,
  DatabaseBackup,
  Download,
  FolderCheck,
  FolderOpen,
  HardDriveDownload,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  getActiveTenantId,
  TENANT_CONTEXT_CHANGED_EVENT,
} from "@/shared/lib/auth/tenant-context";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Separator } from "@/shared/ui/separator";
import { Switch } from "@/shared/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import {
  checkFolderPermission,
  clearBackupHistory,
  clearDirectoryHandle,
  createDefaultBackupConfig,
  formatBackupBytes,
  getBackupConfig,
  getBackupHistory,
  isFolderPickerSupported,
  performLocalBackup,
  pickBackupFolder,
  requestFolderPermission,
  RETENTION_OPTIONS,
  saveBackupConfig,
  type BackupFrequency,
  type FolderPermissionState,
  type LocalBackupConfig,
} from "../lib/local-backup";
import { BackupSettingsSkeleton } from "./SettingsSkeletons";

const INCLUDED_MODULES = [
  "Workspace & Invoice Settings",
  "Revenue Targets",
  "Companies & Customers",
  "Leads & Deals",
  "Projects, Milestones & Schedules",
  "Quotations, Invoices & Payments",
  "Tasks, Meetings & Notes",
  "Timeline Events & Attachment Metadata",
] as const;

const EXCLUDED_DATA = [
  "Active User Sessions",
  "MFA Recovery Codes",
  "Demo Account Audit Logs",
  "Verification Tokens & Passwords",
] as const;

function formatTimestamp(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return format(date, "MMM d, yyyy 'at' h:mm a");
}

function getPermissionBadge(permission: FolderPermissionState, folderName: string | null) {
  if (permission === "unsupported" || !folderName || permission === "none") {
    return (
      <Badge variant="secondary" className="gap-1.5 text-muted-foreground">
        <Download className="size-3.5" aria-hidden="true" />
        Default: Downloads
      </Badge>
    );
  }
  if (permission === "granted") {
    return (
      <Badge variant="secondary" className="gap-1.5 text-emerald-700 dark:text-emerald-400">
        <FolderCheck className="size-3.5" aria-hidden="true" />
        Connected
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1.5 text-amber-700 dark:text-amber-400">
      <Clock className="size-3.5" aria-hidden="true" />
      Permission Needed
    </Badge>
  );
}

const BackupSettings = () => {
  const { user } = useAuth();
  const [activeTenantId, setActiveTenantId] = useState<string>(() => getActiveTenantId() ?? "");

  useEffect(() => {
    const syncTenant = () => {
      setActiveTenantId(getActiveTenantId() ?? "");
    };
    syncTenant();
    window.addEventListener(TENANT_CONTEXT_CHANGED_EVENT, syncTenant);
    return () => {
      window.removeEventListener(TENANT_CONTEXT_CHANGED_EVENT, syncTenant);
    };
  }, []);

  const tenantId =
    user?.tenantId || activeTenantId || user?.ownCompanyWorkspace?.tenantId || "";
  const isDemo = user?.isDemoAccount === true;
  const queryClient = useQueryClient();
  const folderSupported = isFolderPickerSupported();
  const [activeAction, setActiveAction] = useState<"download" | "folder" | null>(null);

  const backupStateQuery = useQuery({
    queryKey: ["local-backup-state", tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const [config, history, permission] = await Promise.all([
        getBackupConfig(tenantId),
        getBackupHistory(tenantId),
        checkFolderPermission(tenantId),
      ]);
      return { config, history, permission };
    },
    staleTime: 1000 * 30,
  });

  const config: LocalBackupConfig =
    backupStateQuery.data?.config ?? createDefaultBackupConfig(tenantId);
  const history = backupStateQuery.data?.history ?? [];
  const permission: FolderPermissionState =
    backupStateQuery.data?.permission ?? (folderSupported ? "none" : "unsupported");

  const invalidateState = () =>
    queryClient.invalidateQueries({ queryKey: ["local-backup-state", tenantId] });

  const updateConfigMutation = useMutation({
    mutationFn: async (patch: Partial<LocalBackupConfig>) => {
      const current = await getBackupConfig(tenantId);
      return saveBackupConfig({ ...current, ...patch });
    },
    onSuccess: () => {
      void invalidateState();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to save backup settings.");
    },
  });

  const pickFolderMutation = useMutation({
    mutationFn: () => pickBackupFolder(tenantId),
    onSuccess: (updated) => {
      void invalidateState();
      toast.success(`Backup folder connected: ${updated.folderName}`);
    },
    onError: (err) => {
      if (err instanceof DOMException && err.name === "AbortError") return;
      toast.error(err instanceof Error ? err.message : "Failed to select backup folder.");
    },
  });

  const grantPermissionMutation = useMutation({
    mutationFn: () => requestFolderPermission(tenantId),
    onSuccess: (next) => {
      void invalidateState();
      if (next === "granted") {
        toast.success("Folder access granted.");
      } else {
        toast.error("Folder access was not granted.");
      }
    },
  });

  const disconnectFolderMutation = useMutation({
    mutationFn: () => clearDirectoryHandle(tenantId),
    onSuccess: () => {
      void invalidateState();
      toast.success("Local backup folder disconnected.");
    },
  });

  const runBackupMutation = useMutation({
    mutationFn: async (destination: "download" | "folder") => {
      setActiveAction(destination);
      return performLocalBackup({
        tenantId,
        mode: "manual",
        destination,
      });
    },
    onSuccess: (result) => {
      void invalidateState();
      const destLabel =
        result.destination === "folder" ? "saved to local folder" : "downloaded to your PC";
      toast.success(`Backup ${destLabel}`, {
        description: `${result.fileName} (${result.recordCount} records, ${formatBackupBytes(result.sizeBytes)})`,
      });
    },
    onError: (err) => {
      void invalidateState();
      toast.error(err instanceof Error ? err.message : "Backup failed.");
    },
    onSettled: () => {
      setActiveAction(null);
    },
  });

  const clearHistoryMutation = useMutation({
    mutationFn: () => clearBackupHistory(tenantId),
    onSuccess: () => {
      void invalidateState();
      toast.success("Backup history cleared.");
    },
  });

  if (backupStateQuery.isLoading) {
    return <BackupSettingsSkeleton />;
  }

  const isBusy =
    runBackupMutation.isPending ||
    pickFolderMutation.isPending ||
    grantPermissionMutation.isPending ||
    disconnectFolderMutation.isPending;

  return (
    <div className="space-y-4">
      {isDemo && (
        <CRMCard hoverable={false} className="border-amber-500/40 bg-amber-500/5 p-4">
          <p className="text-sm text-foreground">
            Workspace backups are disabled in the demo workspace.
          </p>
        </CRMCard>
      )}

      {/* Manual Backup Card */}
      <CRMCard hoverable={false} className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <DatabaseBackup className="size-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">Manual Backup</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Export your complete workspace CRM data as a checksum-verified ZIP archive to your local PC.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {folderSupported && config.folderName && permission === "granted" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDemo || isBusy}
                onClick={() => runBackupMutation.mutate("folder")}
              >
                {activeAction === "folder" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <HardDriveDownload className="size-4" aria-hidden="true" />
                )}
                <span>Save to Folder</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={isDemo || isBusy}
              onClick={() => runBackupMutation.mutate("download")}
            >
              {activeAction === "download" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              <span>Download Backup</span>
            </Button>
          </div>
        </div>

        {config.lastBackupStatus === "failed" && config.lastBackupError && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {config.lastBackupError}
          </div>
        )}

        <Separator />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Last Backup</p>
            <p className="text-sm font-medium text-foreground">
              {formatTimestamp(config.lastBackupAt)}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Records Exported</p>
            <p className="text-sm font-medium text-foreground">
              {config.lastBackupRecordCount ?? "—"}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Archive Size</p>
            <p className="text-sm font-medium text-foreground">
              {config.lastBackupSizeBytes ? formatBackupBytes(config.lastBackupSizeBytes) : "—"}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Last Status</p>
            <div>
              {config.lastBackupStatus === "success" ? (
                <Badge variant="secondary" className="gap-1.5 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Success
                </Badge>
              ) : config.lastBackupStatus === "failed" ? (
                <Badge variant="destructive" className="gap-1.5">
                  <XCircle className="size-3.5" aria-hidden="true" />
                  Failed
                </Badge>
              ) : (
                <span className="text-sm text-muted-foreground">—</span>
              )}
            </div>
          </div>
        </div>
      </CRMCard>

      {/* Local Backup Storage Card */}
      <CRMCard hoverable={false} className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <FolderOpen className="size-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">Local Backup Storage</h2>
              {getPermissionBadge(permission, config.folderName)}
            </div>
            <p className="text-xs text-muted-foreground">
              Backups save to your browser&apos;s default Downloads folder automatically. Optionally connect a custom folder (Chrome / Edge) to save directly without download prompts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {config.folderName && permission === "prompt" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDemo || isBusy}
                onClick={() => grantPermissionMutation.mutate()}
              >
                {grantPermissionMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="size-4" aria-hidden="true" />
                )}
                <span>Grant Access</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDemo || !folderSupported || isBusy}
              onClick={() => pickFolderMutation.mutate()}
            >
              {pickFolderMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <FolderOpen className="size-4" aria-hidden="true" />
              )}
              <span>{config.folderName ? "Change Folder" : "Select Folder"}</span>
            </Button>
            {config.folderName && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isDemo || isBusy}
                onClick={() => disconnectFolderMutation.mutate()}
              >
                {disconnectFolderMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-4" aria-hidden="true" />
                )}
                <span>Disconnect</span>
              </Button>
            )}
          </div>
        </div>

        <Separator />

        <div className="text-xs text-muted-foreground space-y-1">
          {config.folderName ? (
            <p>
              Selected folder:{" "}
              <span className="font-medium text-foreground">{config.folderName}</span>
              {permission !== "granted" && (
                <span> (falls back to Browser Downloads until access is granted).</span>
              )}
            </p>
          ) : (
            <p>
              Default location:{" "}
              <span className="font-medium text-foreground">Browser Downloads</span>{" "}
              (where files downloaded from this browser are saved).
            </p>
          )}
          {!folderSupported && (
            <p>
              Custom folder selection requires a Chromium browser (Google Chrome or Microsoft Edge). Backups will save to Browser Downloads automatically.
            </p>
          )}
        </div>
      </CRMCard>

      {/* Auto Backup Schedule Card */}
      <CRMCard hoverable={false} className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Label htmlFor="auto-backup-toggle" className="text-sm font-semibold text-foreground">
              Auto Backup Schedule
            </Label>
            <p className="text-xs text-muted-foreground">
              Automatically save a backup when you open the CRM on the selected schedule. Stored per browser for this workspace.
            </p>
          </div>
          <Switch
            id="auto-backup-toggle"
            checked={config.autoBackupEnabled}
            disabled={isDemo || updateConfigMutation.isPending}
            onCheckedChange={(checked) => {
              updateConfigMutation.mutate({ autoBackupEnabled: checked });
              toast.success(checked ? "Auto backup enabled." : "Auto backup disabled.");
            }}
          />
        </div>

        <Separator />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="backup-frequency" className="text-xs font-medium text-muted-foreground">
              Frequency
            </Label>
            <Select
              value={config.frequency}
              disabled={isDemo || !config.autoBackupEnabled || updateConfigMutation.isPending}
              onValueChange={(value) => {
                updateConfigMutation.mutate({ frequency: value as BackupFrequency });
                toast.success("Backup frequency updated.");
              }}
            >
              <SelectTrigger id="backup-frequency" className="w-full">
                <SelectValue placeholder="Select frequency" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily (every 24 hours)</SelectItem>
                <SelectItem value="weekly">Weekly (every 7 days)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="backup-retention" className="text-xs font-medium text-muted-foreground">
              Folder Retention
            </Label>
            <Select
              value={String(config.retentionCount)}
              disabled={isDemo || updateConfigMutation.isPending}
              onValueChange={(value) => {
                updateConfigMutation.mutate({ retentionCount: Number(value) });
                toast.success("Retention count updated.");
              }}
            >
              <SelectTrigger id="backup-retention" className="w-full">
                <SelectValue placeholder="Select retention" />
              </SelectTrigger>
              <SelectContent>
                {RETENTION_OPTIONS.map((count) => (
                  <SelectItem key={count} value={String(count)}>
                    Keep last {count} backups
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CRMCard>

      {/* Backup Scope & Security Card */}
      <CRMCard hoverable={false} className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground">Backup Scope & Security</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <p className="font-medium text-foreground">Included in backup (JSON + manifest.json)</p>
            <ul className="space-y-1 text-muted-foreground list-disc list-inside">
              {INCLUDED_MODULES.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-foreground">Excluded for security</p>
            <ul className="space-y-1 text-muted-foreground list-disc list-inside">
              {EXCLUDED_DATA.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="pt-1 text-muted-foreground">
              Every archive includes a SHA-256 integrity checksum in manifest.json.
            </p>
          </div>
        </div>
      </CRMCard>

      {/* Recent History Card */}
      <CRMCard hoverable={false} className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-foreground">Recent Backup History</h2>
            <p className="text-xs text-muted-foreground">
              Tracks up to 20 recent backups triggered from this browser.
            </p>
          </div>
          {history.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={clearHistoryMutation.isPending}
              onClick={() => clearHistoryMutation.mutate()}
            >
              {clearHistoryMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              <span>Clear Log</span>
            </Button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            No backups recorded on this browser yet. Click &ldquo;Download Backup&rdquo; to create your first archive.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead className="text-right">Records</TableHead>
                  <TableHead className="text-right">Size</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="text-xs">
                      <div className="font-medium whitespace-nowrap">{entry.fileName}</div>
                      {entry.status === "failed" && entry.error && (
                        <div className="text-destructive mt-0.5 max-w-md break-words">
                          {entry.error}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatTimestamp(entry.createdAt)}
                    </TableCell>
                    <TableCell className="text-xs capitalize">{entry.mode}</TableCell>
                    <TableCell className="text-xs">
                      {entry.destination === "download" ? "Downloads" : "Folder"}
                    </TableCell>
                    <TableCell className="text-xs text-right tabular-nums">
                      {entry.recordCount}
                    </TableCell>
                    <TableCell className="text-xs text-right tabular-nums">
                      {entry.status === "success" ? formatBackupBytes(entry.sizeBytes) : "—"}
                    </TableCell>
                    <TableCell>
                      {entry.status === "success" ? (
                        <Badge variant="secondary" className="gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                          Saved
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="gap-1">
                          <XCircle className="size-3" aria-hidden="true" />
                          Failed
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CRMCard>
    </div>
  );
};

export default BackupSettings;
