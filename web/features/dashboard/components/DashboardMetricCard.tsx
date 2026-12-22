"use client";

import React from "react";
import { LucideIcon, Minus, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { Skeleton } from "@/shared/ui/skeleton";
import { AppIcon } from "@/shared/components/icons/app-icon";

export type DashboardMetricColor = "emerald" | "purple" | "blue" | "pink" | "primary";

interface DashboardCardTheme {
  bgClass: string;
  borderClass: string;
  iconColor: string;
  ghostIconColor: string;
  trendColor: string;
  titleColor: string;
  valueColor: string;
  sparklineStroke: string;
}

const CARD_THEMES: Record<DashboardMetricColor, DashboardCardTheme> = {
  emerald: {
    bgClass: "bg-gradient-to-br from-emerald-500/12 via-emerald-500/8 to-teal-500/5",
    borderClass: "border-emerald-500/20 hover:border-emerald-500/35",
    iconColor: "text-emerald-600",
    ghostIconColor: "text-emerald-500/35",
    trendColor: "text-emerald-700",
    titleColor: "text-emerald-900/85",
    valueColor: "text-emerald-950",
    sparklineStroke: "oklch(0.48 0.165 157)",
  },
  purple: {
    bgClass: "bg-gradient-to-br from-violet-500/12 via-purple-500/8 to-indigo-500/5",
    borderClass: "border-violet-500/20 hover:border-violet-500/35",
    iconColor: "text-violet-600",
    ghostIconColor: "text-violet-500/35",
    trendColor: "text-violet-700",
    titleColor: "text-violet-900/85",
    valueColor: "text-violet-950",
    sparklineStroke: "oklch(0.50 0.22 295)",
  },
  blue: {
    bgClass: "bg-gradient-to-br from-blue-500/12 via-sky-500/8 to-cyan-500/5",
    borderClass: "border-blue-500/20 hover:border-blue-500/35",
    iconColor: "text-blue-600",
    ghostIconColor: "text-blue-500/35",
    trendColor: "text-blue-700",
    titleColor: "text-blue-900/85",
    valueColor: "text-blue-950",
    sparklineStroke: "oklch(0.50 0.18 250)",
  },
  pink: {
    bgClass: "bg-gradient-to-br from-pink-500/12 via-rose-500/8 to-fuchsia-500/5",
    borderClass: "border-pink-500/20 hover:border-pink-500/35",
    iconColor: "text-pink-600",
    ghostIconColor: "text-pink-500/35",
    trendColor: "text-pink-700",
    titleColor: "text-pink-900/85",
    valueColor: "text-pink-950",
    sparklineStroke: "oklch(0.54 0.20 350)",
  },
  primary: {
    bgClass: "bg-gradient-to-br from-primary/12 via-primary/8 to-primary/5",
    borderClass: "border-primary/20 hover:border-primary/35",
    iconColor: "text-primary",
    ghostIconColor: "text-primary/35",
    trendColor: "text-primary",
    titleColor: "text-foreground/85",
    valueColor: "text-foreground",
    sparklineStroke: "var(--primary)",
  },
};

function RealSparkline({
  data,
  strokeColor,
}: {
  data?: { value: number }[];
  strokeColor: string;
}) {
  if (!Array.isArray(data) || data.length < 2) return null;
  const values = data.map((d) => (Number.isFinite(d?.value) ? Number(d.value) : 0));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;

  // Render real flat or trending line — never a fabricated decorative wave.
  const width = 76;
  const height = 28;
  const padX = 2;
  const padY = 4;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const points = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * usableW;
    const y = range === 0 ? height / 2 : padY + usableH - ((v - min) / range) * usableH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className="overflow-visible opacity-85"
    >
      <polyline
        points={points.join(" ")}
        stroke={strokeColor}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface DashboardMetricCardProps {
  title: string;
  value: string | number;
  change?: string;
  trend?: "up" | "down" | "neutral";
  icon?: LucideIcon;
  color?: DashboardMetricColor;
  sparklineData?: { value: number }[];
  delay?: number;
  loading?: boolean;
  className?: string;
}

export function DashboardMetricCard({
  title,
  value,
  change,
  trend = "neutral",
  icon: Icon,
  color = "emerald",
  sparklineData,
  delay = 0,
  loading = false,
  className,
}: DashboardMetricCardProps) {
  const config = CARD_THEMES[color] ?? CARD_THEMES.emerald;
  const isUp = trend === "up";
  const isDown = trend === "down";

  const displayChange =
    change && change !== "N/A"
      ? !isUp && !isDown && change.startsWith("+")
        ? change.slice(1)
        : change
      : undefined;

  return (
    <div
      style={delay ? { animationDelay: `${delay * 1000}ms` } : undefined}
      className={cn(
        "group relative overflow-hidden min-w-0 flex flex-col justify-between select-none",
        "rounded-xl p-5",
        "border shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5",
        "animate-in fade-in slide-in-from-bottom-2 duration-300 fill-mode-both",
        config.bgClass,
        config.borderClass,
        className
      )}
    >
      {/* Top row: Layered icon + optional real trend */}
      <div className="flex items-center justify-between gap-3 z-10">
        {Icon && (
          <div className="relative inline-flex items-center justify-center select-none">
            <div
              className={cn("absolute -top-1 -left-1.5 opacity-35", config.ghostIconColor)}
              aria-hidden="true"
            >
              <AppIcon icon={Icon} name={title} size={28} />
            </div>
            <div className={cn("relative z-10", config.iconColor)}>
              <AppIcon icon={Icon} name={title} size={24} />
            </div>
          </div>
        )}

        {loading ? (
          <Skeleton className="h-5 w-14 rounded-full opacity-60" />
        ) : (
          displayChange && (
            <div
              className={cn(
                "flex items-center gap-0.5 text-xs sm:text-sm font-bold tracking-tight shrink-0",
                config.trendColor
              )}
            >
              {isUp && <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />}
              {isDown && <ArrowDownRight className="w-3.5 h-3.5 stroke-[2.5]" />}
              {!isUp && !isDown && <Minus className="w-3 h-3 stroke-[2.5]" />}
              <span>{displayChange}</span>
            </div>
          )
        )}
      </div>

      {/* Bottom row: Label + Hero Value + Real Sparkline */}
      <div className="flex items-end justify-between gap-2 mt-4 sm:mt-5 z-10">
        <div className="flex-1 min-w-0 space-y-0.5">
          <p className={cn("text-xs sm:text-sm font-semibold tracking-tight truncate", config.titleColor)}>
            {title}
          </p>

          {loading ? (
            <Skeleton className="h-8 w-24 rounded-md opacity-60 mt-1" />
          ) : (
            <h3
              className={cn(
                "text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums truncate leading-tight",
                config.valueColor
              )}
            >
              {value}
            </h3>
          )}
        </div>

        {!loading && sparklineData && sparklineData.length >= 2 && (
          <div className="shrink-0 mb-0.5">
            <RealSparkline data={sparklineData} strokeColor={config.sparklineStroke} />
          </div>
        )}
      </div>
    </div>
  );
}
