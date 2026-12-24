"use client";

import React from "react";
import { LucideIcon, Minus, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { Skeleton } from "@/shared/ui/skeleton";
import { AppIcon } from "@/shared/components/icons/app-icon";

/**
 * Architectural Rule — Metric Card Usage:
 * CRMMetricCard and CRMMetricsGrid are NOT global CRM page requirements.
 *
 * Allowed / Expected:
 * - Dashboard (/dashboard)
 * - Analytics / Reports (/reports, /analytics)
 *
 * NOT required by default on standard CRUD/list pages:
 * - Contacts, Companies, Deals, Tasks, Invoices, Quotations, Employees, Settings, Super Admin.
 */

export type SemanticTone = "neutral" | "primary" | "success" | "warning" | "destructive";

export type MetricColor =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "destructive"
  | "emerald"
  | "cyan"
  | "indigo"
  | "violet"
  | "orange"
  | "pink"
  | "blue"
  | "purple"
  | "slate";

interface MetricIconTheme {
  iconBgClass: string;
  iconColorClass: string;
  cardBgClass: string;
  cardBorderClass: string;
  trendUpClass: string;
  trendDownClass: string;
}

const DEFAULT_TREND_UP = "text-emerald-600 dark:text-emerald-400";
const DEFAULT_TREND_DOWN = "text-destructive";

const ICON_THEMES: Record<MetricColor, MetricIconTheme> = {
  primary: {
    iconBgClass: "bg-primary/12 border-primary/20",
    iconColorClass: "text-primary",
    cardBgClass: "bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-card",
    cardBorderClass: "border-emerald-500/20 hover:border-emerald-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  emerald: {
    iconBgClass: "bg-emerald-500/12 border-emerald-500/20",
    iconColorClass: "text-emerald-600 dark:text-emerald-400",
    cardBgClass: "bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-card",
    cardBorderClass: "border-emerald-500/20 hover:border-emerald-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  success: {
    iconBgClass: "bg-emerald-500/12 border-emerald-500/20",
    iconColorClass: "text-emerald-600 dark:text-emerald-400",
    cardBgClass: "bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-card",
    cardBorderClass: "border-emerald-500/20 hover:border-emerald-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  violet: {
    iconBgClass: "bg-violet-500/12 border-violet-500/20",
    iconColorClass: "text-violet-600 dark:text-violet-400",
    cardBgClass: "bg-gradient-to-br from-violet-500/10 via-violet-500/5 to-card",
    cardBorderClass: "border-violet-500/20 hover:border-violet-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  purple: {
    iconBgClass: "bg-purple-500/12 border-purple-500/20",
    iconColorClass: "text-purple-600 dark:text-purple-400",
    cardBgClass: "bg-gradient-to-br from-purple-500/10 via-violet-500/5 to-card",
    cardBorderClass: "border-purple-500/20 hover:border-purple-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  orange: {
    iconBgClass: "bg-amber-500/12 border-amber-500/20",
    iconColorClass: "text-amber-600 dark:text-amber-400",
    cardBgClass: "bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-card",
    cardBorderClass: "border-amber-500/20 hover:border-amber-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  warning: {
    iconBgClass: "bg-amber-500/12 border-amber-500/20",
    iconColorClass: "text-amber-600 dark:text-amber-400",
    cardBgClass: "bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-card",
    cardBorderClass: "border-amber-500/20 hover:border-amber-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  pink: {
    iconBgClass: "bg-pink-500/12 border-pink-500/20",
    iconColorClass: "text-pink-600 dark:text-pink-400",
    cardBgClass: "bg-gradient-to-br from-pink-500/10 via-rose-500/5 to-card",
    cardBorderClass: "border-pink-500/20 hover:border-pink-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  destructive: {
    iconBgClass: "bg-destructive/12 border-destructive/20",
    iconColorClass: "text-destructive",
    cardBgClass: "bg-gradient-to-br from-destructive/10 via-destructive/5 to-card",
    cardBorderClass: "border-destructive/20 hover:border-destructive/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  blue: {
    iconBgClass: "bg-blue-500/12 border-blue-500/20",
    iconColorClass: "text-blue-600 dark:text-blue-400",
    cardBgClass: "bg-gradient-to-br from-blue-500/10 via-sky-500/5 to-card",
    cardBorderClass: "border-blue-500/20 hover:border-blue-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  cyan: {
    iconBgClass: "bg-cyan-500/12 border-cyan-500/20",
    iconColorClass: "text-cyan-600 dark:text-cyan-400",
    cardBgClass: "bg-gradient-to-br from-cyan-500/10 via-teal-500/5 to-card",
    cardBorderClass: "border-cyan-500/20 hover:border-cyan-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  indigo: {
    iconBgClass: "bg-indigo-500/12 border-indigo-500/20",
    iconColorClass: "text-indigo-600 dark:text-indigo-400",
    cardBgClass: "bg-gradient-to-br from-indigo-500/10 via-indigo-500/5 to-card",
    cardBorderClass: "border-indigo-500/20 hover:border-indigo-500/40",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  neutral: {
    iconBgClass: "bg-muted border-border/60",
    iconColorClass: "text-muted-foreground",
    cardBgClass: "bg-card",
    cardBorderClass: "border-border hover:border-primary/30",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
  slate: {
    iconBgClass: "bg-muted border-border/60",
    iconColorClass: "text-muted-foreground",
    cardBgClass: "bg-card",
    cardBorderClass: "border-border hover:border-primary/30",
    trendUpClass: DEFAULT_TREND_UP,
    trendDownClass: DEFAULT_TREND_DOWN,
  },
};

export interface CRMMetricCardProps {
  /** Metric label / title */
  title?: string;
  /** Canonical label prop (alias for title) */
  label?: string;
  value: string | number;
  change?: string;
  trend?: "up" | "down" | "neutral";
  icon?: LucideIcon;
  /** Override icon colour classes if needed */
  iconColor?: string;
  /** Optional real series data — never fabricated when absent */
  sparklineData?: { value: number }[];
  /** Stagger delay in seconds */
  delay?: number;
  /** Canonical semantic tone */
  tone?: SemanticTone;
  /** Legacy color prop mapped to semantic icon accent */
  color?: MetricColor;
  loading?: boolean;
  comparisonText?: string;
  /** Additional classes for the card root */
  className?: string;
  /** Hide the bottom skeletons during loading state */
  hideBottomSkeletons?: boolean;
  /** Surface variant: 'default' (neutral card) or 'tinted' (theme-matched soft gradient) */
  variant?: "default" | "tinted";
}

export const CRMMetricCard = ({
  title: directTitle,
  label,
  value,
  change,
  trend = "neutral",
  icon: Icon,
  iconColor,
  delay = 0,
  tone: directTone,
  color,
  loading = false,
  comparisonText,
  className,
  hideBottomSkeletons = false,
  variant = "default",
}: CRMMetricCardProps) => {
  const title = directTitle ?? label;
  const activeColor: MetricColor = color ?? directTone ?? "primary";
  const config = ICON_THEMES[activeColor] ?? ICON_THEMES.primary;

  const isUp = trend === "up";
  const isDown = trend === "down";

  const displayChange = change
    ? !isUp && !isDown && change.startsWith("+")
      ? change.slice(1)
      : change
    : undefined;

  return (
    <div
      style={delay ? { animationDelay: `${delay * 1000}ms` } : undefined}
      className={cn(
        "group relative min-w-0 flex flex-col justify-between",
        "rounded-xl border p-4 sm:p-5",
        "shadow-xs transition-[border-color,box-shadow] duration-200",
        variant === "tinted"
          ? cn(config.cardBgClass, config.cardBorderClass, "hover:shadow-sm")
          : "border-border bg-card hover:border-primary/30",
        "animate-in fade-in duration-200 fill-mode-both",
        className
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs sm:text-sm font-medium text-muted-foreground truncate">
          {title}
        </p>

        {Icon && (
          <div
            className={cn(
              "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border",
              config.iconBgClass,
              config.iconColorClass,
              iconColor
            )}
          >
            <AppIcon icon={Icon} name={title} size={16} />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-1.5 min-w-0">
        {loading ? (
          <Skeleton className="h-8 w-24 rounded-md" />
        ) : (
          <h3 className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-foreground truncate leading-tight">
            {value}
          </h3>
        )}

        <div className="flex items-center gap-2 min-h-[18px] min-w-0">
          {loading && !hideBottomSkeletons ? (
            <Skeleton className="h-4 w-16 rounded-md" />
          ) : (
            displayChange && (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 text-xs font-medium shrink-0",
                  isUp && config.trendUpClass,
                  isDown && config.trendDownClass,
                  !isUp && !isDown && "text-muted-foreground"
                )}
              >
                {isUp && <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {isDown && <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {!isUp && !isDown && <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />}
                <span>{displayChange}</span>
              </span>
            )
          )}

          {comparisonText && !loading && (
            <span className="text-xs text-muted-foreground truncate">
              {comparisonText}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
