"use client";

import React from "react";
import { AlertCircle, RefreshCw, Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/shared/ui/button";

import { cn } from "@/shared/lib/utils";
import {
  PageHeaderSkeleton,
  MetricCardSkeleton,
  ToolbarSkeleton,
  TableSkeleton,
} from "@/shared/components/skeletons";

import { CRMPageContainer } from "./CRMPageContainer";
import { CRMPageHeader, type CRMPageHeaderAction } from "./CRMPageHeader";
import { CRMTableCard } from "./CRMTableCard";

/**
 * Metric Card Usage Rule:
 * CRMMetricCard / CRMMetricsGrid are NOT global page requirements.
 * They are designated strictly for Dashboard and Analytics/Reports.
 * Standard CRUD/list pages must not display metric cards or metric skeletons.
 */
export interface LoadingStateProps {
  label?: string;
  message?: string;
  variant?: "skeleton" | "spinner";
  /** Explicitly enable metric card skeletons (Allowed only for Dashboard & Analytics) */
  showMetrics?: boolean;
  className?: string;
  /** Number of table skeleton rows (default: 8) */
  rows?: number;
  /** Number of table skeleton columns (default: 6) */
  cols?: number;
  /** Whether the first column displays an avatar (default: true) */
  hasAvatar?: boolean;
  /** Whether pagination controls are shown below the table (default: true) */
  showPagination?: boolean;
  /** Enable twoStageScroll layout on CRMPageContainer (default: true) */
  twoStageScroll?: boolean;
  /** Dedicated page title for the header */
  title?: string;
  /** Dedicated page description for the header */
  description?: string;
  /** Dedicated page icon for the header */
  icon?: LucideIcon;
  /** Primary action button configuration */
  primaryAction?: CRMPageHeaderAction;
  /** Secondary action buttons configuration */
  secondaryActions?: CRMPageHeaderAction[];
}

export interface ErrorStateProps {
  title?: string;
  message?: string;
  description?: string;
  onRetry?: () => void | Promise<void>;
  isRetrying?: boolean;
  secondaryAction?: {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
  };
  className?: string;
}

export function PageLoadingState({
  label,
  message,
  variant = "skeleton",
  showMetrics = false,
  className,
  rows = 8,
  cols = 6,
  hasAvatar = true,
  showPagination = true,
  twoStageScroll = true,
  title,
  description,
  icon,
  primaryAction,
  secondaryActions,
}: LoadingStateProps) {
  const displayMessage = message ?? label;

  if (variant === "spinner") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn("flex min-h-[320px] flex-col items-center justify-center gap-3 p-6 text-center", className)}
      >
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        {displayMessage && (
          <p className="text-xs font-medium text-muted-foreground">{displayMessage}</p>
        )}
        <span className="sr-only">{displayMessage || "Loading page content..."}</span>
      </div>
    );
  }

  return (
    <CRMPageContainer twoStageScroll={twoStageScroll} className={className}>
      <span role="status" className="sr-only">{displayMessage || "Loading page content..."}</span>

      {title ? (
        <CRMPageHeader
          title={title}
          description={description}
          icon={icon}
          primaryAction={primaryAction}
          secondaryActions={secondaryActions}
        />
      ) : <PageHeaderSkeleton />}

      {/* Metrics Grid Skeleton — Rendered only when showMetrics is explicitly true */}
      {showMetrics && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <MetricCardSkeleton />
          <MetricCardSkeleton />
          <MetricCardSkeleton />
        </div>
      )}

      {/* Canonical Data Card Container with Toolbar and Table Skeletons */}
      <CRMTableCard>
        <div className="shrink-0">
          <ToolbarSkeleton />
        </div>
        <div className="flex-1 min-h-0 flex flex-col">
          <TableSkeleton
            rows={rows}
            cols={cols}
            showPagination={showPagination}
            hasAvatar={hasAvatar}
          />
        </div>
      </CRMTableCard>
    </CRMPageContainer>
  );
}




export function PageErrorState({
  title = "Something went wrong",
  message,
  description,
  onRetry,
  isRetrying = false,
  secondaryAction,
  className,
}: ErrorStateProps) {
  const displayDesc =
    description ??
    message ??
    "An unexpected error occurred while loading this page.";
  const SecondaryIcon = secondaryAction?.icon;

  return (
    <div
      className={cn(
        "flex flex-1 min-h-[420px] items-center justify-center px-4 py-12",
        className
      )}
      role="alert"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
        {/* Top subtle status accent band */}
        <div className="relative flex flex-col items-center px-6 pt-8 pb-6 text-center bg-gradient-to-b from-destructive/[0.04] via-destructive/[0.015] to-transparent">
          <div className="relative flex size-14 items-center justify-center rounded-2xl bg-destructive/[0.08] ring-1 ring-destructive/15 shadow-xs">
            <div className="flex size-10 items-center justify-center rounded-xl bg-background border border-destructive/20 shadow-xs">
              <AlertCircle className="size-5 text-destructive" aria-hidden="true" />
            </div>
          </div>

          <h2 className="mt-5 text-lg font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
            {displayDesc}
          </p>
        </div>

        {(onRetry || secondaryAction) && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-border/60 bg-muted/25 px-6 py-4">
            {onRetry && (
              <Button
                type="button"
                onClick={() => void onRetry()}
                disabled={isRetrying}
                size="sm"
                className="h-9 min-w-[128px] gap-2 px-4 font-semibold shadow-xs cursor-pointer"
              >
                <RefreshCw
                  className={cn("size-3.5", isRetrying && "animate-spin")}
                  aria-hidden="true"
                />
                <span>{isRetrying ? "Retrying…" : "Try Again"}</span>
              </Button>
            )}
            {secondaryAction && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={secondaryAction.onClick}
                className="h-9 gap-2 px-4 font-semibold cursor-pointer"
              >
                {SecondaryIcon && (
                  <SecondaryIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                )}
                <span>{secondaryAction.label}</span>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
