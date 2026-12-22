"use client";

import React, { useState } from "react";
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
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import client from "@/shared/lib/api/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import { Skeleton } from "@/shared/ui/skeleton";
import { Switch } from "@/shared/ui/switch";

interface DemoAccountInfo {
  configured: boolean;
  serviceRoleReady: boolean;
  migrationRequired: boolean;
  userId: string | null;
  email?: string | null;
  username: string | null;
  isEnabled: boolean;
  activeSessions: number;
  lastPasswordChangedAt: string | null;
  lastResetAt: string | null;
  resetInProgress: boolean;
  sessionInvalidatedAt: string | null;
  lastUpdatedAt: string | null;
  configSource:
    | "DEMO_ACCOUNT_CONFIG"
    | "DEMO_ACCOUNT_USER_ID"
    | "DEMO_ACCOUNT_EMAIL"
    | null;
  notFound?: boolean;
}

function randomInt(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

function generateClientDemoEmail(current?: string): string {
  const base = "demo@simpluxe.in";
  if (!current || current.trim().toLowerCase() !== base) {
    return base;
  }
  const tag = 100 + randomInt(900);
  return `demo.${tag}@simpluxe.in`;
}

function generateClientDemoPassword(): string {
  const words = ["Simpluxe", "DemoCrm", "Welcome", "Preview"];
  const symbols = ["@", "#", "!"];
  const word = words[randomInt(words.length)];
  const sym = symbols[randomInt(symbols.length)];
  const num = 1000 + randomInt(9000);
  return `${word}${sym}${num}`;
}

function getErrorMsg(err: unknown, fallback: string): string {
  if (typeof err === "object" && err !== null) {
    const candidate = err as {
      response?: { data?: { message?: string } };
      message?: string;
    };
    return candidate.response?.data?.message || candidate.message || fallback;
  }
  return fallback;
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function DemoManagementSettings() {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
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

  // Provisioning form state (used when no demo account exists yet)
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

  // Sync form state whenever server snapshot updates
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

  if (isLoading) {
    return (
      <CRMCard hoverable={false} className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Separator />
        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-9 w-32" />
        </div>
      </CRMCard>
    );
  }

  if (error) {
    return (
      <CRMCard hoverable={false}>
        <div className="flex items-start gap-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{getErrorMsg(error, "Unable to load demo account settings.")}</span>
        </div>
      </CRMCard>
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
      <CRMCard hoverable={false} className="space-y-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              Generate &amp; Create Demo Account
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            {data?.notFound
              ? "No active demo user was found in Supabase Auth. Generate credentials below to create an isolated demo account and populate meaningful sample CRM data."
              : "Generate a demo login email and password below to create the isolated demo workspace and populate sample CRM data."}
          </p>
        </div>

        <Separator />

        <form onSubmit={handleProvision} className="space-y-5">
          <div className="space-y-1.5 max-w-lg">
            <Label htmlFor="setup-demo-email" className="text-xs font-medium text-foreground">
              Demo Login Email (Username)
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="setup-demo-email"
                type="email"
                value={setupEmail}
                onChange={(e) => setSetupEmail(e.target.value)}
                placeholder="demo@simpluxe.in"
                autoComplete="off"
                disabled={provisionMutation.isPending}
                required
                className="h-9 text-sm"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={provisionMutation.isPending}
                onClick={() => setSetupEmail(generateClientDemoEmail(setupEmail))}
                className="gap-1.5 shrink-0 h-9"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!setupEmail}
                onClick={() => void handleCopy("Demo email", setupEmail)}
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
          </div>

          <div className="space-y-1.5 max-w-lg">
            <Label htmlFor="setup-demo-password" className="text-xs font-medium text-foreground">
              Demo Password
            </Label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  id="setup-demo-password"
                  type={showSetupPassword ? "text" : "password"}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  disabled={provisionMutation.isPending}
                  required
                  className="h-9 pr-9 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowSetupPassword((prev) => !prev)}
                  aria-label={showSetupPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  {showSetupPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={provisionMutation.isPending}
                onClick={() => {
                  setSetupPassword(generateClientDemoPassword());
                  setShowSetupPassword(true);
                }}
                className="gap-1.5 shrink-0 h-9"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!setupPassword}
                onClick={() => void handleCopy("Demo password", setupPassword)}
                aria-label="Copy demo password"
                className="h-9 px-2.5 shrink-0"
              >
                {copiedField === "Demo password" ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Creates an isolated demo workspace with sample companies, contacts, leads, deals, tasks, meetings, quotations, invoices, and payments.
            </p>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              size="sm"
              disabled={provisionMutation.isPending}
              className="gap-2"
            >
              {provisionMutation.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Creating Demo Account &amp; Data...
                </>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5" />
                  Create Demo Account &amp; Add Sample Data
                </>
              )}
            </Button>
          </div>
        </form>
      </CRMCard>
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
        <div
          role="status"
          className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
              <span>Demo Credentials Ready</span>
            </div>
            <button
              type="button"
              onClick={() => setLastCredentials(null)}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Dismiss
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-md border bg-background px-3 py-2">
              <div className="truncate">
                <span className="text-muted-foreground mr-1.5">Email:</span>
                <span className="font-mono text-foreground">{lastCredentials.email}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("Email", lastCredentials.email)}
                className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                aria-label="Copy email"
              >
                {copiedField === "Email" ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-md border bg-background px-3 py-2">
              <div className="truncate">
                <span className="text-muted-foreground mr-1.5">Password:</span>
                <span className="font-mono text-foreground">{lastCredentials.password}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy("Password", lastCredentials.password)}
                className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                aria-label="Copy password"
              >
                {copiedField === "Password" ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <CRMCard hoverable={false} className="space-y-6">
        {/* Status & Access Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Demo Account Status
              </h3>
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
                placeholder="demo@simpluxe.in"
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
            <h3 className="text-sm font-semibold text-foreground">
              Revoke Demo Sessions
            </h3>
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
            <h3 className="text-sm font-semibold text-foreground">
              Reset Demo Data
            </h3>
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

      {/* Revoke Confirmation Dialog */}
      <AlertDialog open={showRevokeDialog} onOpenChange={setShowRevokeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke all demo sessions?</AlertDialogTitle>
            <AlertDialogDescription>
              All existing demo access tokens and active sessions will be invalidated immediately. The demo user will need to sign in again. Owner sessions are never affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revokeMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                revokeMutation.mutate();
              }}
              disabled={revokeMutation.isPending}
              className="gap-2"
            >
              {revokeMutation.isPending && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              Revoke Sessions
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Confirmation Dialog */}
      <AlertDialog open={showResetDialog} onOpenChange={setShowResetDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset demo workspace data?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces all CRM records inside the isolated demo workspace with the original fictional dataset. Production data, demo credentials, and workspace membership are preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5 py-1">
            <Label htmlFor="demo-reset-confirm" className="text-xs font-medium text-foreground">
              Type <span className="font-mono font-semibold">RESET</span> to confirm
            </Label>
            <Input
              id="demo-reset-confirm"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="RESET"
              autoComplete="off"
              disabled={resetMutation.isPending}
              className="h-9 text-sm font-mono"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={resetConfirmText !== "RESET" || resetMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (resetConfirmText === "RESET") {
                  resetMutation.mutate();
                }
              }}
              className="gap-2"
            >
              {resetMutation.isPending && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              Reset Data
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
