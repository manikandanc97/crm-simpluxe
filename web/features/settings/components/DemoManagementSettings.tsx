"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  RotateCcw,
  Save,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import client from "@/shared/lib/api/client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import { Switch } from "@/shared/ui/switch";
import { DemoCredentialsBanner } from "./demo-management/DemoCredentialsBanner";

const DemoRevokeDialog = dynamic(
  () => import("./demo-management/DemoActionDialogs").then((mod) => ({ default: mod.DemoRevokeDialog })),
  { ssr: false }
);

const DemoResetDialog = dynamic(
  () => import("./demo-management/DemoActionDialogs").then((mod) => ({ default: mod.DemoResetDialog })),
  { ssr: false }
);
import {
  type DemoAccountInfo,
  formatTimestamp,
  generateClientDemoEmail,
  generateClientDemoPassword,
  getErrorMsg,
} from "./demo-management/demo-management-helpers";
import { DemoProvisionCard } from "./demo-management/DemoProvisionCard";
import { DemoSettingsSkeleton } from "./SettingsSkeletons";

export default function DemoManagementSettings() {
  const queryClient = useQueryClient();

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["demo-account-settings"],
    queryFn: async () => {
      const res = await client.get<{ success: boolean; data: DemoAccountInfo }>(
        "/auth/demo-account"
      );
      return res.data.data;
    },
    staleTime: 10000,
    retry: false,
  });

  const [username, setUsername] = useState("");
  const [isEnabled, setIsEnabled] = useState(true);
  const [syncedKey, setSyncedKey] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [showRevokeDialog, setShowRevokeDialog] = useState(false);
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");

  const [setupEmail, setSetupEmail] = useState(() => generateClientDemoEmail());
  const [setupPassword, setSetupPassword] = useState(() => generateClientDemoPassword());
  const [showSetupPassword, setShowSetupPassword] = useState(true);
  const [lastCredentials, setLastCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      toast.success(`${label} copied to clipboard.`);
      setTimeout(() => {
        setCopiedField((prev) => (prev === label ? null : prev));
      }, 2000);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  };

  const currentSyncKey = data
    ? `${data.username ?? ""}|${data.isEnabled}|${data.lastUpdatedAt ?? ""}`
    : "";
  if (data && currentSyncKey !== syncedKey) {
    setSyncedKey(currentSyncKey);
    setUsername(data.username ?? "");
    setIsEnabled(data.isEnabled);
  }

  const updateMutation = useMutation({
    mutationFn: async (payload: {
      email?: string;
      password?: string;
      isEnabled?: boolean;
    }) => {
      const res = await client.patch<{
        success: boolean;
        message: string;
        data: Partial<DemoAccountInfo>;
      }>("/auth/demo-account", payload);
      return { res: res.data, payload };
    },
    onSuccess: ({ res, payload }) => {
      toast.success(res.message || "Demo account settings saved.");
      if (payload.password) {
        setLastCredentials({
          email: res.data.username || payload.email || data?.username || "",
          password: payload.password,
        });
      }
      setPassword("");
      setConfirmPassword("");
      void queryClient.invalidateQueries({ queryKey: ["demo-account-settings"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMsg(err, "Failed to save demo account settings."));
    },
  });

  const provisionMutation = useMutation({
    mutationFn: async (payload: { email: string; password: string }) => {
      const res = await client.post<{
        success: boolean;
        message: string;
        data: DemoAccountInfo;
      }>("/auth/demo-account", payload);
      return { res: res.data, payload };
    },
    onSuccess: ({ res, payload }) => {
      toast.success(res.message || "Demo account created with sample data.");
      setLastCredentials({
        email: res.data.username || payload.email,
        password: payload.password,
      });
      void queryClient.invalidateQueries({ queryKey: ["demo-account-settings"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMsg(err, "Failed to create demo account."));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async () => {
      const res = await client.post<{
        success: boolean;
        message: string;
        data: { revokedSessions: number; sessionInvalidatedAt: string };
      }>("/auth/demo-account/revoke-sessions");
      return res.data;
    },
    onSuccess: (res) => {
      toast.success(res.message || "All demo sessions revoked.");
      setShowRevokeDialog(false);
      void queryClient.invalidateQueries({ queryKey: ["demo-account-settings"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMsg(err, "Failed to revoke demo sessions."));
    },
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      const res = await client.post<{
        success: boolean;
        message: string;
      }>("/auth/demo-account/reset", { confirmation: "RESET" });
      return res.data;
    },
    onSuccess: (res) => {
      toast.success(res.message || "Demo workspace data reset successfully.");
      setShowResetDialog(false);
      setResetConfirmText("");
      void queryClient.invalidateQueries({ queryKey: ["demo-account-settings"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMsg(err, "Failed to reset demo workspace data."));
    },
  });

  const isBusy =
    updateMutation.isPending ||
    provisionMutation.isPending ||
    revokeMutation.isPending ||
    resetMutation.isPending;

  const isReady = Boolean(
    data?.configured &&
      data?.serviceRoleReady &&
      !data?.notFound &&
      !data?.migrationRequired
  );

  const normalizedUsername = username.trim().toLowerCase();
  const currentUsername = (data?.username ?? "").trim().toLowerCase();
  const usernameChanged = Boolean(
    data && normalizedUsername && normalizedUsername !== currentUsername
  );
  const statusChanged = Boolean(data && isEnabled !== data.isEnabled);
  const passwordChanged = Boolean(password);
  const hasUnsavedChanges = usernameChanged || statusChanged || passwordChanged;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReady || !hasUnsavedChanges) {
      toast.info("No changes to save.");
      return;
    }

    if (usernameChanged && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedUsername)) {
      toast.error("Please enter a valid demo login email address.");
      return;
    }

    if (passwordChanged) {
      if (password.length < 8) {
        toast.error("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        toast.error("Passwords do not match.");
        return;
      }
    }

    const payload: {
      email?: string;
      password?: string;
      isEnabled?: boolean;
    } = {};

    if (usernameChanged) payload.email = normalizedUsername;
    if (passwordChanged) payload.password = password;
    if (statusChanged) payload.isEnabled = isEnabled;

    updateMutation.mutate(payload);
  };

  if (isPending) return <DemoSettingsSkeleton />;

  if (error && !data) {
    return (
      <PageErrorState
        title="Unable to load demo account settings"
        message={getErrorMsg(error, "Try again to view the demo account.")}
        onRetry={() => void refetch()}
        className="min-h-0"
      />
    );
  }

  if (!data?.serviceRoleReady) {
    return (
      <CRMCard hoverable={false}>
        <div className="flex items-start gap-3 text-sm text-muted-foreground">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-warning" />
          <span>
            Server configuration required: set{" "}
            <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded text-foreground">
              SUPABASE_SERVICE_ROLE_KEY
            </code>{" "}
            on the server to manage the demo account.
          </span>
        </div>
      </CRMCard>
    );
  }

  const handleProvision = (e: React.FormEvent) => {
    e.preventDefault();
    const email = setupEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Please enter a valid demo login email address.");
      return;
    }
    if (setupPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    provisionMutation.mutate({ email, password: setupPassword });
  };

  if (!data?.configured || data?.notFound) {
    return (
      <DemoProvisionCard
        setupEmail={setupEmail}
        setSetupEmail={setSetupEmail}
        setupPassword={setupPassword}
        setSetupPassword={setSetupPassword}
        showSetupPassword={showSetupPassword}
        setShowSetupPassword={setShowSetupPassword}
        copiedField={copiedField}
        isPending={provisionMutation.isPending}
        onCopy={(label, value) => void handleCopy(label, value)}
        onSubmit={handleProvision}
      />
    );
  }

  return (
    <div className="space-y-6">
      {data.migrationRequired && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm text-foreground"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-warning" />
          <p>
            Database migration pending. Apply{" "}
            <code className="font-mono text-xs bg-background/70 px-1 py-0.5 rounded">
              prisma/migrations/20261221_phase5_demo_management/migration.sql
            </code>{" "}
            to enable persistent demo management controls.
          </p>
        </div>
      )}

      {lastCredentials && (
        <DemoCredentialsBanner
          credentials={lastCredentials}
          copiedField={copiedField}
          onCopy={(label, value) => void handleCopy(label, value)}
          onDismiss={() => setLastCredentials(null)}
        />
      )}

      <CRMCard hoverable={false} className="space-y-6">
        {/* Status & Access Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">Demo Account Status</h3>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  data.isEnabled ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    data.isEnabled ? "bg-primary" : "bg-muted-foreground/50"
                  }`}
                />
                {data.isEnabled ? "Enabled" : "Disabled"}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              When disabled, new logins and existing demo sessions are blocked immediately.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Label htmlFor="demo-access-switch" className="text-xs text-muted-foreground">
              {isEnabled ? "Access enabled" : "Access disabled"}
            </Label>
            <Switch
              id="demo-access-switch"
              checked={isEnabled}
              onCheckedChange={setIsEnabled}
              disabled={isBusy || !isReady}
              aria-label="Enable or disable demo access"
            />
          </div>
        </div>

        <Separator />

        {/* Credentials Form */}
        <form onSubmit={handleSave} className="space-y-5">
          <div className="space-y-1.5 max-w-lg">
            <Label htmlFor="demo-login-email" className="text-xs font-medium text-foreground">
              Demo Login Email
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="demo-login-email"
                type="email"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter email address"
                autoComplete="off"
                disabled={isBusy || !isReady}
                required
                className="h-9 text-sm"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy || !isReady}
                onClick={() => setUsername(generateClientDemoEmail(username))}
                className="gap-1.5 shrink-0 h-9"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!username}
                onClick={() => void handleCopy("Demo email", username)}
                aria-label="Copy demo email"
                className="h-9 px-2.5 shrink-0"
              >
                {copiedField === "Demo email" ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Stored in database. Maps securely to the permanent demo identity and cannot match the owner email.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="demo-new-password" className="text-xs font-medium text-foreground">
                  New Password
                </Label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy || !isReady}
                    onClick={() => {
                      const generated = generateClientDemoPassword();
                      setPassword(generated);
                      setConfirmPassword(generated);
                      setShowPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    Generate
                  </button>
                  {password && (
                    <button
                      type="button"
                      onClick={() => void handleCopy("New password", password)}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {copiedField === "New password" ? (
                        <Check className="h-3 w-3 text-primary" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>
                  )}
                </div>
              </div>
              <div className="relative">
                <Input
                  id="demo-new-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Leave blank to keep current"
                  autoComplete="new-password"
                  disabled={isBusy || !isReady}
                  className="h-9 pr-9 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="demo-confirm-password"
                className="text-xs font-medium text-foreground"
              >
                Confirm New Password
              </Label>
              <Input
                id="demo-confirm-password"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                disabled={isBusy || !isReady || !password}
                className="h-9 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-muted-foreground">
              Last password change: {formatTimestamp(data.lastPasswordChangedAt)}
            </p>
            <Button
              type="submit"
              size="sm"
              disabled={isBusy || !isReady || !hasUnsavedChanges}
              className="gap-2 shrink-0"
            >
              {updateMutation.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </form>

        <Separator />

        {/* Revoke Sessions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">Revoke Demo Sessions</h3>
            <p className="text-xs text-muted-foreground">
              Immediately signs out all active demo tokens ({data.activeSessions} tracked). Never affects owner sessions.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy || !isReady}
            onClick={() => setShowRevokeDialog(true)}
            className="gap-2 shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Revoke All Sessions
          </Button>
        </div>

        <Separator />

        {/* Manual Demo Data Reset */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">Reset Demo Data</h3>
            <p className="text-xs text-muted-foreground">
              Restores the isolated demo workspace to its original fictional dataset. Last reset: {formatTimestamp(data.lastResetAt)}.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy || !isReady || data.resetInProgress}
            onClick={() => {
              setResetConfirmText("");
              setShowResetDialog(true);
            }}
            className="gap-2 shrink-0 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
          >
            {data.resetInProgress || resetMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            Reset Demo Data
          </Button>
        </div>

        {updateMutation.isSuccess && !hasUnsavedChanges && (
          <div className="flex items-center gap-2 text-xs text-primary pt-1">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>All changes are saved.</span>
          </div>
        )}
      </CRMCard>

      {showRevokeDialog && (
        <DemoRevokeDialog
          open={showRevokeDialog}
          onOpenChange={setShowRevokeDialog}
          isPending={revokeMutation.isPending}
          onConfirm={() => revokeMutation.mutate()}
        />
      )}

      {showResetDialog && (
        <DemoResetDialog
          open={showResetDialog}
          onOpenChange={setShowResetDialog}
          confirmText={resetConfirmText}
          setConfirmText={setResetConfirmText}
          isPending={resetMutation.isPending}
          onConfirm={() => resetMutation.mutate()}
        />
      )}
    </div>
  );
}
