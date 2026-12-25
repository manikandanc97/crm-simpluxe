"use client";

import { Check, Copy, Eye, EyeOff, Loader2, Sparkles, UserPlus } from "lucide-react";
import React from "react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Separator } from "@/shared/ui/separator";
import {
  generateClientDemoEmail,
  generateClientDemoPassword,
} from "./demo-management-helpers";

export function DemoProvisionCard({
  setupEmail,
  setSetupEmail,
  setupPassword,
  setSetupPassword,
  showSetupPassword,
  setShowSetupPassword,
  copiedField,
  isPending,
  onCopy,
  onSubmit,
}: {
  setupEmail: string;
  setSetupEmail: (value: string) => void;
  setupPassword: string;
  setSetupPassword: (value: string) => void;
  showSetupPassword: boolean;
  setShowSetupPassword: React.Dispatch<React.SetStateAction<boolean>>;
  copiedField: string | null;
  isPending: boolean;
  onCopy: (label: string, value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <CRMCard hoverable={false} className="space-y-6">
      <EmptyState
        size="sm"
        variant="onboarding"
        icon={UserPlus}
        title="No demo account configured"
        description="Create a demo login below to provision an isolated workspace with sample CRM data."
      />

      <Separator />

      <form onSubmit={onSubmit} className="space-y-5">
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
              placeholder="Enter email address"
              autoComplete="off"
              disabled={isPending}
              required
              className="h-9 text-sm"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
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
              onClick={() => onCopy("Demo email", setupEmail)}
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
                disabled={isPending}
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
              disabled={isPending}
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
              onClick={() => onCopy("Demo password", setupPassword)}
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
          <Button type="submit" size="sm" disabled={isPending} className="gap-2">
            {isPending ? (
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
