"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle, Clock } from "lucide-react";

interface VerifyResponse {
  valid: boolean;
  status: "VERIFIED" | "SUPERSEDED" | "CANCELLED" | "EXPIRED" | "INVALID" | "RATE_LIMITED";
  documentType?: "QUOTATION" | "INVOICE";
  documentNumber?: string;
  issuedAt?: string | null;
  originalTotal?: number;
  currency?: string;
  revisionNumber?: number;
  issuerName?: string;
  issuerLogo?: string | null;
  integrityVerified?: boolean;
  message?: string;
}

function formatMoney(amount: number, currency = "INR") {
  const hasPaise = Math.abs(Math.round(amount * 100) % 100) !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

const STATUS_META = {
  VERIFIED: {
    label: "Verified Document",
    icon: CheckCircle2,
    className: "text-success bg-success/15 border-success/25",
    description: "This document matches the original issued record.",
  },
  SUPERSEDED: {
    label: "Superseded Document",
    icon: AlertTriangle,
    className: "text-warning-foreground bg-warning/15 border-warning/30",
    description: "A newer revision of this document has been issued.",
  },
  CANCELLED: {
    label: "Cancelled Document",
    icon: XCircle,
    className: "text-destructive bg-destructive/15 border-destructive/25",
    description: "This document has been cancelled and is no longer valid.",
  },
  EXPIRED: {
    label: "Expired Quotation",
    icon: Clock,
    className: "text-warning-foreground bg-warning/15 border-warning/30",
    description: "The validity period for this quotation has ended.",
  },
  INVALID: {
    label: "Invalid Document",
    icon: XCircle,
    className: "text-destructive bg-destructive/15 border-destructive/25",
    description: "No valid issued document matches this verification code.",
  },
  RATE_LIMITED: {
    label: "Too Many Requests",
    icon: Clock,
    className: "text-muted-foreground bg-muted border-border/50",
    description: "Please wait a moment before verifying again.",
  },
} as const;

export function VerifyDocumentClient({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<VerifyResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/verify/${encodeURIComponent(token)}`, {
      method: "GET",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    })
      .then((res) => res.json())
      .then((data: VerifyResponse) => {
        if (active) setResult(data);
      })
      .catch(() => {
        if (active) setResult({ valid: false, status: "INVALID" });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const statusKey = result?.status ?? "INVALID";
  const meta = STATUS_META[statusKey] ?? STATUS_META.INVALID;
  const Icon = meta.icon;

  return (
    <main className="min-h-screen bg-muted/40 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 sm:p-8 shadow-xs">
        <header className="mb-6 flex items-center justify-between border-b border-border pb-4">
          {result?.issuerLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={result.issuerLogo}
              alt={result.issuerName || "Simpluxe"}
              className="h-8 w-auto max-w-[140px] object-contain"
            />
          ) : (
            <span className="text-base font-bold tracking-tight text-foreground">
              {result?.issuerName || "Simpluxe"}
            </span>
          )}
          <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Verification
          </span>
        </header>

        {loading ? (
          <div className="space-y-4 py-4" aria-busy="true">
            <div className="h-12 w-full animate-pulse rounded-lg bg-muted" />
            <div className="space-y-2.5 pt-2">
              <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className={`flex items-start gap-3 rounded-lg border p-3.5 ${meta.className}`}>
              <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold">{meta.label}</p>
                <p className="mt-0.5 text-xs opacity-90">{result?.message || meta.description}</p>
              </div>
            </div>

            {result?.documentNumber && (
              <dl className="divide-y divide-border text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-muted-foreground">Document Type</dt>
                  <dd className="font-medium text-foreground">
                    {result.documentType === "INVOICE" ? "Invoice" : "Quotation"}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-muted-foreground">Document Number</dt>
                  <dd className="font-mono font-semibold text-foreground">
                    {result.documentNumber}
                  </dd>
                </div>
                {result.revisionNumber && result.revisionNumber > 1 && (
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">Revision</dt>
                    <dd className="font-medium tabular-nums text-foreground">
                      Rev {result.revisionNumber}
                    </dd>
                  </div>
                )}
                {result.issuedAt && (
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">Issued Date</dt>
                    <dd className="font-medium text-foreground">
                      {formatDate(result.issuedAt)}
                    </dd>
                  </div>
                )}
                {typeof result.originalTotal === "number" && (
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-muted-foreground">Original Total</dt>
                    <dd className="font-mono font-semibold tabular-nums text-foreground">
                      {formatMoney(result.originalTotal, result.currency || "INR")}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-muted-foreground">Currency</dt>
                  <dd className="font-medium text-foreground">
                    {result.currency || "INR"}
                  </dd>
                </div>
              </dl>
            )}

            <p className="pt-2 text-center text-[11px] text-muted-foreground">
              Compare these details against the document you received.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
