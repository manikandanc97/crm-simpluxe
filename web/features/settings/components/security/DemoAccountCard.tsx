"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  KeyRound,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Save,
  ShieldCheck,
} from "lucide-react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import client from "@/shared/lib/api/client";
import { toast } from "sonner";

interface DemoAccountInfo {
  configured: boolean;
  serviceRoleReady: boolean;
  userId: string | null;
  email: string | null;
  name: string | null;
  lastUpdatedAt: string | null;
  configSource: "DEMO_ACCOUNT_USER_ID" | "DEMO_ACCOUNT_EMAIL" | null;
  notFound?: boolean;
}

function getErrorMsg(err: unknown, fallback: string): string {
  if (typeof err === "object" && err !== null) {
    const candidate = err as { response?: { data?: { message?: string } }; message?: string };
    return candidate.response?.data?.message || candidate.message || fallback;
  }
  return fallback;
}

export function DemoAccountCard() {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["demo-account-settings"],
    queryFn: async () => {
      const res = await client.get<{ success: boolean; data: DemoAccountInfo }>(
        "/auth/demo-account"
      );
      return res.data.data;
    },
    staleTime: 30000,
    retry: false,
  });

  const [email, setEmail] = useState("");
  const [prevDataEmail, setPrevDataEmail] = useState<string | null | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  if (data?.email !== prevDataEmail) {
    setPrevDataEmail(data?.email);
    if (data?.email) {
      setEmail(data.email);
    }
  }

  const mutation = useMutation({
    mutationFn: async (payload: { email?: string; password?: string }) => {
      const res = await client.patch<{
        success: boolean;
        message: string;
        data: { userId: string; email: string | null; lastUpdatedAt: string | null };
      }>("/auth/demo-account", payload);
      return res.data;
    },
    onSuccess: (res) => {
      toast.success(res.message || "Demo account credentials updated.");
      setPassword("");
      setConfirmPassword("");
      void queryClient.invalidateQueries({ queryKey: ["demo-account-settings"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMsg(err, "Failed to update demo account credentials."));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedEmail = email.trim().toLowerCase();
    const currentEmail = (data?.email || "").trim().toLowerCase();
    const emailChanged = Boolean(trimmedEmail && trimmedEmail !== currentEmail);
    const passwordChanged = Boolean(password);

    if (!emailChanged && !passwordChanged) {
      toast.info("Enter a new email or password to save changes.");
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

    const payload: { email?: string; password?: string } = {};
    if (emailChanged) payload.email = trimmedEmail;
    if (passwordChanged) payload.password = password;

    mutation.mutate(payload);
  };

  const isReady = Boolean(data?.configured && data?.serviceRoleReady && !data?.notFound);

  return (
    <CRMCard className="flex flex-col justify-between">
      <div>
        {/* Card Header */}
        <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-border/50">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold tracking-tight text-foreground">
                Demo Account Control
              </h4>
              <p className="crm-type-caption text-muted-foreground font-medium">
                Manage the demo account username (email) and password
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className="crm-type-overline tracking-wider px-2 py-0.5 text-primary border-primary/20 bg-primary/5 gap-1"
          >
            <ShieldCheck className="w-3 h-3" />
            Super Admin Only
          </Badge>
        </div>

        {/* Loading / Error / Setup Notice States */}
        {isLoading ? (
          <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground font-medium">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            Loading demo account configuration...
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl border border-destructive/20 bg-destructive/5 flex items-start gap-2.5 text-xs text-destructive font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{getErrorMsg(error, "Unable to load demo account settings.")}</span>
          </div>
        ) : !data?.serviceRoleReady ? (
          <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-400 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <code className="font-mono text-[11px] bg-amber-500/10 px-1 py-0.5 rounded">
                SUPABASE_SERVICE_ROLE_KEY
              </code>{" "}
              is required on the server to read or update demo account credentials.
            </span>
          </div>
        ) : !data?.configured || data?.notFound ? (
          <div className="p-4 rounded-xl border border-border/60 bg-muted/30 flex items-start gap-2.5 text-xs text-muted-foreground font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                {data?.notFound
                  ? "Configured demo account was not found in Supabase Auth."
                  : "Demo account is not configured yet."}
              </p>
              <p>
                Add{" "}
                <code className="font-mono text-[11px] bg-muted px-1 py-0.5 rounded text-foreground">
                  DEMO_ACCOUNT_USER_ID
                </code>{" "}
                (recommended) or{" "}
                <code className="font-mono text-[11px] bg-muted px-1 py-0.5 rounded text-foreground">
                  DEMO_ACCOUNT_EMAIL
                </code>{" "}
                to <code className="font-mono text-[11px] bg-muted px-1 py-0.5 rounded text-foreground">.env.local</code> and restart the server.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Demo Email / Username */}
              <div className="space-y-1.5">
                <Label htmlFor="demo-email" className="text-xs font-semibold text-foreground/90">
                  Demo Username (Email)
                </Label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="demo-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="demo@example.com"
                    required
                    disabled={mutation.isPending}
                    className="pl-8.5 h-9 text-xs rounded-lg border-border/70 bg-background"
                  />
                </div>
              </div>

              {/* New Password */}
              <div className="space-y-1.5">
                <Label htmlFor="demo-password" className="text-xs font-semibold text-foreground/90">
                  New Password
                </Label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="demo-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Leave blank to keep current"
                    autoComplete="new-password"
                    disabled={mutation.isPending}
                    className="pl-8.5 pr-9 h-9 text-xs rounded-lg border-border/70 bg-background"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="demo-password-confirm"
                  className="text-xs font-semibold text-foreground/90"
                >
                  Confirm New Password
                </Label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="demo-password-confirm"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    disabled={mutation.isPending || !password}
                    className="pl-8.5 h-9 text-xs rounded-lg border-border/70 bg-background"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border/50">
              <p className="crm-type-caption text-muted-foreground font-medium">
                {data.configSource === "DEMO_ACCOUNT_EMAIL"
                  ? "Tip: Using DEMO_ACCOUNT_USER_ID in .env.local keeps this link active after email changes."
                  : "Changes take effect immediately in Supabase Auth."}
              </p>

              <Button
                type="submit"
                size="sm"
                disabled={mutation.isPending || !isReady}
                className="h-8.5 px-4 text-xs font-semibold gap-1.5 rounded-lg shrink-0"
              >
                {mutation.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    Update Demo Credentials
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </CRMCard>
  );
}
