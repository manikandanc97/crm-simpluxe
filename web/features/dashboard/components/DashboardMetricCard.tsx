"use client";

import React, { useId } from "react";
import { LucideIcon, ArrowUpRight, ArrowDownRight } from "lucide-react";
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
  const gradientId = useId();
  if (!Array.isArray(data) || data.length < 2) return null;
  const values = data.map((d) => (Number.isFinite(d?.value) ? Number(d.value) : 0));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;

  // Render real flat or trending line — never a fabricated decorative wave.
  const width = 76;
  const height = 28;
  const padX = 3;
  const padY = 4;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  const baselineY = height - padY;

  const coords = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * usableW;
    const y =
      range === 0
        ? max === 0
          ? baselineY
          : height / 2
        : padY + usableH - ((v - min) / range) * usableH;
    return { x, y };
  });

  const linePoints = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPoints = `${first.x.toFixed(1)},${baselineY.toFixed(1)} ${linePoints} ${last.x.toFixed(1)},${baselineY.toFixed(1)}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className="overflow-visible"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {(range > 0 || max > 0) && (
        <polygon points={areaPoints} fill={`url(#${gradientId})`} />
      )}
      <polyline
        points={linePoints}
        stroke={strokeColor}
        strokeOpacity={range === 0 && max === 0 ? 0.45 : 0.9}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={last.x.toFixed(1)}
        cy={last.y.toFixed(1)}
        r="2.4"
        fill={strokeColor}
        fillOpacity={range === 0 && max === 0 ? 0.5 : 0.95}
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
        "rounded-xl p-3.5 sm:p-5",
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
                config.trendColor,
                !isUp && !isDown && "opacity-70 font-semibold"
              )}
            >
              {isUp && <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />}
              {isDown && <ArrowDownRight className="w-3.5 h-3.5 stroke-[2.5]" />}
              <span>{displayChange}</span>
            </div>
          )
        )}
      </div>

      {/* Bottom row: Label + Hero Value + Real Sparkline */}
      <div className="flex items-end justify-between gap-2 mt-3 sm:mt-5 z-10">
        <div className="flex-1 min-w-0 space-y-0.5">
          <p className={cn("crm-type-caption sm:text-sm font-semibold tracking-tight truncate", config.titleColor)}>
            {title}
          </p>

          {loading ? (
            <Skeleton className="h-6 sm:h-8 w-16 sm:w-24 rounded-md opacity-60 mt-1" />
          ) : (
            <h3
              className={cn(
                "text-lg sm:text-3xl font-extrabold tracking-tight tabular-nums truncate leading-tight",
                config.valueColor
              )}
            >
              {value}
            </h3>
          )}
        </div>

        {!loading && sparklineData && sparklineData.length >= 2 && (
          <div className="hidden sm:block shrink-0 mb-0.5">
            <RealSparkline data={sparklineData} strokeColor={config.sparklineStroke} />
          </div>
        )}
      </div>
    </div>
  );
}
