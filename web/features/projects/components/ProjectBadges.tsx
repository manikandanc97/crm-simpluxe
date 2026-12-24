"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Progress } from "@/shared/ui/progress";
import { cn } from "@/shared/lib/utils";
import type {
  DerivedProjectPaymentStatus,
  MilestoneStatus,
  ProjectFinancialSummary,
  ProjectStatus,
  ProjectTaxBasis,
} from "@/shared/types/project";
import {
  getPaymentProgressPercent,
  MILESTONE_STATUS_META,
  PAYMENT_STATUS_META,
  PROJECT_STATUS_META,
  TAX_BASIS_META,
} from "../utils/project-display";

export function ProjectStatusBadge({
  status,
  className,
}: {
  status: ProjectStatus;
  className?: string;
}) {
  const meta = PROJECT_STATUS_META[status] ?? PROJECT_STATUS_META.NOT_STARTED;
  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1.5 font-medium whitespace-nowrap text-xs px-2 py-0.5 rounded-full border",
        meta.className,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full shrink-0", meta.dotClass)} />
      {meta.label}
    </Badge>
  );
}

export function ProjectPaymentBadge({
  status,
  className,
}: {
  status: DerivedProjectPaymentStatus;
  className?: string;
}) {
  const meta =
    PAYMENT_STATUS_META[status] ?? PAYMENT_STATUS_META.UNSPECIFIED_TAX_BASIS;
  const isAmbiguous = status === "UNSPECIFIED_TAX_BASIS";
  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1 font-medium whitespace-nowrap text-xs px-2 py-0.5 rounded-full border",
        meta.className,
        className
      )}
    >
      {isAmbiguous && <AlertTriangle className="size-3 shrink-0" />}
      {meta.label}
    </Badge>
  );
}

export function TaxBasisBadge({
  taxBasis,
  className,
}: {
  taxBasis: ProjectTaxBasis;
  className?: string;
}) {
  const meta = TAX_BASIS_META[taxBasis] ?? TAX_BASIS_META.UNSPECIFIED;
  const isUnspecified = taxBasis === "UNSPECIFIED";
  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1 font-medium whitespace-nowrap text-[11px] px-2 py-0.5 rounded-full border",
        isUnspecified
          ? "bg-warning/15 text-warning-foreground border-warning/30"
          : "bg-muted text-muted-foreground border-border/50",
        className
      )}
    >
      {isUnspecified && <AlertTriangle className="size-3 shrink-0" />}
      {meta.shortLabel}
    </Badge>
  );
}

export function MilestoneStatusBadge({
  status,
  className,
}: {
  status: MilestoneStatus;
  className?: string;
}) {
  const meta = MILESTONE_STATUS_META[status] ?? MILESTONE_STATUS_META.PENDING;
  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center font-medium whitespace-nowrap text-xs px-2 py-0.5 rounded-full border",
        meta.className,
        className
      )}
    >
      {meta.label}
    </Badge>
  );
}

export function ProjectPaymentProgress({
  financials,
  compact = false,
}: {
  financials: ProjectFinancialSummary | null | undefined;
  compact?: boolean;
}) {
  if (!financials) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  if (financials.taxBasisAmbiguous) {
    return (
      <div className="flex items-center gap-1.5 text-warning-foreground">
        <AlertTriangle className="size-3.5 shrink-0" />
        <span className="text-xs font-medium whitespace-nowrap">
          GST basis required
        </span>
      </div>
    );
  }

  const percent = getPaymentProgressPercent(financials) ?? 0;

  return (
    <div className={cn("flex flex-col gap-1", compact ? "min-w-24" : "w-full")}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold tabular-nums text-foreground">
          {percent}%
        </span>
        {!compact && (
          <span className="text-muted-foreground">
            {financials.isSettled ? "Settled" : "In progress"}
          </span>
        )}
      </div>
      <Progress
        value={percent}
        aria-label={`Project payment progress: ${percent}%`}
        className="h-1.5 bg-muted"
      />
    </div>
  );
}
