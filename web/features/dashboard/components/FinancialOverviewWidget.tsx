"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Wallet } from "lucide-react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { useDashboardData } from "@/shared/hooks/use-dashboard";
import { useCurrency } from "@/shared/hooks/use-currency";

const ROWS = [
  { key: "invoicedAmount", label: "Invoiced", color: "bg-emerald-600" },
  { key: "outstandingBalance", label: "Outstanding invoices", color: "bg-amber-500" },
  { key: "unbilledAmount", label: "Unbilled", color: "bg-sky-500" },
] as const;

export default function FinancialOverviewWidget() {
  const { data } = useDashboardData();
  const { formatCurrency } = useCurrency();
  const summary = data?.financialSummary;

  const values = useMemo(
    () => [
      ...ROWS.map((row) => ({ ...row, value: summary?.[row.key] ?? 0 })),
      {
        key: "upcoming",
        label: "Upcoming collections",
        value: summary?.upcomingCollectionTotal ?? 0,
        color: "bg-teal-500",
      },
      {
        key: "overdue",
        label: "Overdue collections",
        value: summary?.overdueCollectionTotal ?? 0,
        color: "bg-rose-500",
      },
    ],
    [summary]
  );

  const max = Math.max(1, ...values.map((row) => row.value));

  return (
    <CRMCard
      animate={false}
      noPadding
      className="h-full"
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-5 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-sky-500/10 text-sky-600 rounded-xl border border-sky-500/20 shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <CardTitle>Financial Overview</CardTitle>
            <p className="text-muted-foreground text-xs font-medium mt-0.5 truncate">
              Billing, collections, and unbilled contract value
            </p>
          </div>
        </div>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="text-primary font-bold text-xs uppercase tracking-widest hover:bg-primary/10 rounded-xl px-3 h-8 shrink-0"
        >
          <Link href="/projects">
            <span>View Projects</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="px-6 pb-6 pt-0 space-y-3.5">
        {values.map((row) => (
          <div
            key={row.key}
            className="grid grid-cols-[140px_minmax(0,1fr)_auto] sm:grid-cols-[160px_minmax(0,1fr)_auto] items-center gap-3 sm:gap-4 text-xs sm:text-sm"
          >
            <span className="truncate text-muted-foreground font-medium">
              {row.label}
            </span>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all ${row.color}`}
                style={{
                  width: `${Math.max(row.value > 0 ? 3 : 0, (row.value / max) * 100)}%`,
                }}
              />
            </div>
            <span className="min-w-[5.5rem] text-right font-semibold tabular-nums text-foreground">
              {formatCurrency(row.value)}
            </span>
          </div>
        ))}
        {(summary?.unbilledAmbiguousProjects ?? 0) > 0 && (
          <p className="text-xs text-amber-700 pt-1">
            Unbilled total excludes {summary?.unbilledAmbiguousProjects} project(s) that need a GST basis.
          </p>
        )}
      </CardContent>
    </CRMCard>
  );
}
