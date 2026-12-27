"use client";

import React from "react";
import {
  Clock,
  FolderKanban,
  IndianRupee,
  Wallet,
} from "lucide-react";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import { Skeleton } from "@/shared/ui/skeleton";
import type { ProjectsListSummary } from "@/shared/types/project";
import { toMoneyNumber } from "../utils/project-display";

interface ProjectsSummaryFooterProps {
  summary?: ProjectsListSummary;
  canViewFinancials: boolean;
  loading?: boolean;
}

type SummaryTone = "violet" | "emerald" | "rose" | "blue";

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
  rose: {
    iconBox: "bg-rose-500/10 text-rose-600 border-rose-500/20 dark:text-rose-400",
    value: "text-rose-700 dark:text-rose-400",
    surface: "hover:border-rose-500/30",
  },
  blue: {
    iconBox: "bg-blue-500/10 text-blue-600 border-blue-500/20 dark:text-blue-400",
    value: "text-foreground",
    surface: "hover:border-blue-500/30",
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
        <dt className="truncate crm-type-caption font-medium text-muted-foreground">
          {label}
        </dt>
        <dd className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 sm:flex-nowrap sm:whitespace-nowrap">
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
                <span className="truncate crm-type-caption font-medium text-muted-foreground">
                  {detail}
                </span>
              )}
            </>
          )}
        </dd>
      </div>
    </div>
  );
}

export function ProjectsSummaryFooter({
  summary,
  canViewFinancials,
  loading = false,
}: ProjectsSummaryFooterProps) {
  const currency = summary?.currency || "INR";

  const remainingTotal = summary
    ? summary.totalRemainingAmount !== undefined &&
      summary.totalRemainingAmount !== null
      ? toMoneyNumber(summary.totalRemainingAmount)
      : Math.max(
          0,
          toMoneyNumber(summary.totalContractValue) -
            toMoneyNumber(summary.totalReceivedAmount)
        )
    : 0;

  return (
    <div
      className="shrink-0 border-t border-border/80 bg-muted/25 px-3 py-2.5 sm:px-4"
      aria-label="Projects summary"
    >
      <dl
        className={
          canViewFinancials
            ? "grid grid-cols-2 gap-2 sm:gap-2.5 xl:grid-cols-4"
            : "grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1"
        }
      >
        {canViewFinancials ? (
          <>
            <SummaryItem
              label="Contract Value"
              value={
                <CurrencyValue
                  value={toMoneyNumber(summary?.totalContractValue)}
                  currency={currency}
                />
              }
              icon={IndianRupee}
              loading={loading}
              tone="violet"
            />
            <SummaryItem
              label="Received"
              value={
                <CurrencyValue
                  value={toMoneyNumber(summary?.totalReceivedAmount)}
                  currency={currency}
                />
              }
              icon={Wallet}
              loading={loading}
              tone="emerald"
            />
            <SummaryItem
              label="Remaining"
              value={
                <CurrencyValue value={remainingTotal} currency={currency} />
              }
              detail={
                summary?.taxBasisAmbiguousCount
                  ? `${summary.taxBasisAmbiguousCount} GST pending`
                  : undefined
              }
              icon={Clock}
              loading={loading}
              tone="rose"
            />
          </>
        ) : (
          <>
            <SummaryItem
              label="Total Projects"
              value={summary?.totalProjects ?? 0}
              icon={Clock}
              loading={loading}
              tone="violet"
            />
            <SummaryItem
              label="Completed / Closed"
              value={
                (summary?.statusCounts?.COMPLETED ?? 0) +
                (summary?.statusCounts?.CLOSED ?? 0)
              }
              icon={Wallet}
              loading={loading}
              tone="emerald"
            />
          </>
        )}
        <SummaryItem
          label="Active Projects"
          value={summary?.activeProjects ?? 0}
          detail={
            summary?.totalProjects !== undefined
              ? `of ${summary.totalProjects} total`
              : undefined
          }
          icon={FolderKanban}
          loading={loading}
          tone="blue"
        />
      </dl>
    </div>
  );
}
