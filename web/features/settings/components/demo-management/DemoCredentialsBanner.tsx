"use client";

import { Check, CheckCircle2, Copy, X } from "lucide-react";

export function DemoCredentialsBanner({
  credentials,
  copiedField,
  onCopy,
  onDismiss,
}: {
  credentials: { email: string; password: string };
  copiedField: string | null;
  onCopy: (label: string, value: string) => void;
  onDismiss: () => void;
}) {
  return (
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
          onClick={onDismiss}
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
            <span className="font-mono text-foreground">{credentials.email}</span>
          </div>
          <button
            type="button"
            onClick={() => onCopy("Email", credentials.email)}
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
            <span className="font-mono text-foreground">{credentials.password}</span>
          </div>
          <button
            type="button"
            onClick={() => onCopy("Password", credentials.password)}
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
  );
}
