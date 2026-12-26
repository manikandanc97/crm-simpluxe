"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ReceiptIndianRupee,
} from "lucide-react";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import { Skeleton } from "@/shared/ui/skeleton";

interface InvoicesStats {
  totalInvoiced: number;
  totalInvoicedFormatted?: string;
  totalPaid: number;
  totalPaidFormatted?: string;
  totalPending: number;
  totalPendingFormatted?: string;
  totalOverdue: number;
  totalOverdueFormatted?: string;
  pendingCount?: number;
  overdueCount?: number;
}

interface InvoicesSummaryFooterProps {
  stats?: InvoicesStats;
  currency?: string;
  loading?: boolean;
}

type SummaryTone = "violet" | "emerald" | "amber" | "rose";

const toneStyles: Record<
  SummaryTone,
  {
    iconBox: string;
    value: string;
    surface: string;
  }
> = {
  violet: {
    iconBox: "bg-violet-500/10 text-violet-600 border-violet-500/20 dark:text-violet-400",
    value: "text-foreground",
    surface: "hover:border-violet-500/30",
  },
  emerald: {
    iconBox: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400",
    value: "text-emerald-700 dark:text-emerald-400",
    surface: "hover:border-emerald-500/30",
  },
  amber: {
    iconBox: "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400",
    value: "text-amber-700 dark:text-amber-400",
    surface: "hover:border-amber-500/30",
  },
  rose: {
    iconBox: "bg-rose-500/10 text-rose-600 border-rose-500/20 dark:text-rose-400",
    value: "text-rose-700 dark:text-rose-400",
    surface: "hover:border-rose-500/30",
  },
};

interface SummaryItemProps {
  label: string;
  value: React.ReactNode;
  detail?: string;
  icon: React.ComponentType<{ className?: string }>;
  loading: boolean;
  tone: SummaryTone;
}

function SummaryItem({
  label,
  value,
  detail,
  icon: Icon,
  loading,
  tone,
}: SummaryItemProps) {
  const styles = toneStyles[tone];

  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-xl border border-border/60 bg-background/80 px-2.5 py-2 shadow-2xs transition-colors sm:gap-3 sm:px-3.5 ${styles.surface}`}
    >
      <div
        className={`flex size-7 shrink-0 items-center justify-center rounded-lg border sm:size-8 ${styles.iconBox}`}
        aria-hidden="true"
      >
        <Icon className="size-3.5 sm:size-4" />
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <div className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 sm:flex-nowrap sm:whitespace-nowrap">
          {loading ? (
            <Skeleton className="h-4 w-16 sm:w-20" />
          ) : (
            <>
              <span
                className={`text-sm font-bold tracking-tight tabular-nums ${styles.value}`}
              >
                {value}
              </span>
              {detail && (
                <span className="truncate text-[11px] font-medium text-muted-foreground">
                  {detail}
                </span>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function InvoicesSummaryFooter({
  stats,
  currency = "INR",
  loading = false,
}: InvoicesSummaryFooterProps) {
  return (
    <div
      className="shrink-0 border-t border-border/80 bg-muted/25 px-3 py-2.5 sm:px-4"
      aria-label="Invoices summary"
    >
      <div className="grid grid-cols-2 gap-2 sm:gap-2.5 xl:grid-cols-4">
        <SummaryItem
          label="Total Invoiced"
          value={<CurrencyValue value={stats?.totalInvoiced ?? 0} currency={currency} />}
          icon={ReceiptIndianRupee}
          loading={loading}
          tone="violet"
        />
        <SummaryItem
          label="Collected"
          value={<CurrencyValue value={stats?.totalPaid ?? 0} currency={currency} />}
          icon={CheckCircle2}
          loading={loading}
          tone="emerald"
        />
        <SummaryItem
          label="Pending"
          value={<CurrencyValue value={stats?.totalPending ?? 0} currency={currency} />}
          detail={stats?.pendingCount !== undefined ? `${stats.pendingCount} open` : undefined}
          icon={Clock}
          loading={loading}
          tone="amber"
        />
        <SummaryItem
          label="Overdue"
          value={<CurrencyValue value={stats?.totalOverdue ?? 0} currency={currency} />}
          detail={stats?.overdueCount !== undefined ? `${stats.overdueCount} overdue` : undefined}
          icon={AlertTriangle}
          loading={loading}
          tone="rose"
        />
      </div>
    </div>
  );
}
