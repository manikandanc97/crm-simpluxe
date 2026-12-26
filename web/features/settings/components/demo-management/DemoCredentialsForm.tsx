"use client";

import React from "react";
import { Check, Copy, Eye, EyeOff, Loader2, Save, Sparkles } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  formatTimestamp,
  generateClientDemoEmail,
  generateClientDemoPassword,
} from "./demo-management-helpers";

interface DemoCredentialsFormProps {
  username: string;
  setUsername: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  confirmPassword: string;
  setConfirmPassword: (value: string) => void;
  showPassword: boolean;
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>;
  copiedField: string | null;
  lastPasswordChangedAt?: string | null;
  isBusy: boolean;
  isReady: boolean;
  isSaving: boolean;
  hasUnsavedChanges: boolean;
  onCopy: (label: string, value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function DemoCredentialsForm({
  username,
  setUsername,
  password,
  setPassword,
  confirmPassword,
  setConfirmPassword,
  showPassword,
  setShowPassword,
  copiedField,
  lastPasswordChangedAt,
  isBusy,
  isReady,
  isSaving,
  hasUnsavedChanges,
  onCopy,
  onSubmit,
}: DemoCredentialsFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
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
            onClick={() => onCopy("Demo email", username)}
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
                  onClick={() => onCopy("New password", password)}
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
          Last password change: {formatTimestamp(lastPasswordChangedAt)}
        </p>
        <Button
          type="submit"
          size="sm"
          disabled={isBusy || !isReady || !hasUnsavedChanges}
          className="gap-2 shrink-0"
        >
          {isSaving ? (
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
  );
}
