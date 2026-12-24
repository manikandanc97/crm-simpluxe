"use client";

import React, { useMemo, useState } from "react";
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip } from "recharts";
import { PieChart as PieChartIcon } from "lucide-react";
import { EmptyState } from "@/shared/components/EmptyState";
import { LeadSourceType } from "@/shared/types/report";
import { ChartContainer } from "@/shared/components/charts/ChartContainer";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";
import { CHART_PALETTE, SEMANTIC_CHART_COLORS } from "@/shared/lib/chart-tokens";
import { ReportWidgetCard } from "./ReportWidgetCard";
import { cn } from "@/shared/lib/utils";

interface LeadSourceChartProps {
  data: LeadSourceType[];
  loading?: boolean;
}

interface ChartEntry {
  name: string;
  value: number;
  color: string;
  percentage: string;
  isOther?: boolean;
  groupedItems?: Array<{ name: string; value: number }>;
}

const MAX_DISTINCT_SLICES = 5;

function formatPercentage(value: number, total: number): string {
  if (total <= 0) return "0%";
  const pct = (value / total) * 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1).replace(/\.0$/, "")}%`;
}

function getSliceColor(index: number, isOther?: boolean): string {
  if (isOther) return SEMANTIC_CHART_COLORS.neutral;
  if (index < CHART_PALETTE.length) return CHART_PALETTE[index];
  return SEMANTIC_CHART_COLORS.neutral;
}

interface LeadSourceTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartEntry }>;
}

const CustomLeadSourceTooltip = ({ active, payload }: LeadSourceTooltipProps) => {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload as ChartEntry;

  return (
    <div className="rounded-xl border border-border bg-popover/95 text-popover-foreground p-2.5 px-3 shadow-elevated backdrop-blur-md min-w-[148px] max-w-[220px] select-none z-50">
      <div className="flex items-center gap-2 mb-1">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span className="text-xs font-semibold text-foreground truncate capitalize">
          {item.name}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-3 text-xs tabular-nums">
        <span className="text-muted-foreground font-medium">
          {item.value} {item.value === 1 ? "Lead" : "Leads"}
        </span>
        <span className="text-foreground font-bold">{item.percentage}</span>
      </div>
      {item.isOther && item.groupedItems && item.groupedItems.length > 0 && (
        <div className="mt-2 pt-1.5 border-t border-border/60 space-y-1">
          {item.groupedItems.map((sub) => (
            <div key={sub.name} className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="truncate capitalize">{sub.name}</span>
              <span className="font-medium text-foreground tabular-nums shrink-0">{sub.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const LeadSourceChart = ({ data, loading }: LeadSourceChartProps) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  const sortedSources = useMemo(() => {
    if (!Array.isArray(data)) return [];
    return data
      .filter((d) => (d.value || 0) > 0)
      .map((d) => ({
        name: d.name?.trim() || "Direct",
        value: d.value || 0,
      }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  }, [data]);

  const total = useMemo(
    () => sortedSources.reduce((acc, curr) => acc + curr.value, 0),
    [sortedSources]
  );

  const canGroup = sortedSources.length > CHART_PALETTE.length;

  const chartData = useMemo<ChartEntry[]>(() => {
    if (sortedSources.length === 0) return [];

    if (!canGroup || showAll) {
      return sortedSources.map((entry, idx) => ({
        name: entry.name,
        value: entry.value,
        color: getSliceColor(idx),
        percentage: formatPercentage(entry.value, total),
      }));
    }

    const top = sortedSources.slice(0, MAX_DISTINCT_SLICES);
    const tail = sortedSources.slice(MAX_DISTINCT_SLICES);
    const otherValue = tail.reduce((acc, curr) => acc + curr.value, 0);

    const entries: ChartEntry[] = top.map((entry, idx) => ({
      name: entry.name,
      value: entry.value,
      color: getSliceColor(idx),
      percentage: formatPercentage(entry.value, total),
    }));

    if (otherValue > 0) {
      entries.push({
        name: `Other (${tail.length})`,
        value: otherValue,
        color: getSliceColor(MAX_DISTINCT_SLICES, true),
        percentage: formatPercentage(otherValue, total),
        isOther: true,
        groupedItems: tail,
      });
    }

    return entries;
  }, [sortedSources, canGroup, showAll, total]);

  const hasData = chartData.length > 0 && total > 0;
  const activeEntry = activeIndex !== null ? chartData[activeIndex] ?? null : null;

  return (
    <ReportWidgetCard
      title="Lead Sources"
      description="Distribution by origin"
      icon={PieChartIcon}
      iconName="leadSources"
      iconContainerClassName="bg-primary/10 text-primary border-primary/20"
      iconClassName="text-primary"
      headerRight={
        <div className="text-right shrink-0">
          <p className="text-[11px] text-muted-foreground font-medium">Total Leads</p>
          <p className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight tabular-nums">
            {total}
          </p>
        </div>
      }
    >
      {loading ? (
        <ChartContainer height={196} loading skeletonType="donut">
          <div />
        </ChartContainer>
      ) : !hasData ? (
        <EmptyState
          size="sm"
          icon={PieChartIcon}
          title="No lead sources in this period"
          className="min-h-40 flex-1"
        />
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 w-full flex-1 min-w-0 my-auto">
          {/* Donut Chart with Center KPI */}
          <div className="w-[168px] h-[168px] sm:w-[180px] sm:h-[180px] shrink-0 relative mx-auto sm:mx-0">
            <ChartContainer height={180} minHeight={168} skeletonType="donut" className="w-full h-full">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius="62%"
                  outerRadius="88%"
                  paddingAngle={chartData.length > 1 ? 3 : 0}
                  cornerRadius={chartData.length > 1 ? 5 : 0}
                  dataKey="value"
                  stroke="none"
                  animationDuration={650}
                  onMouseEnter={(_, index) => setActiveIndex(index)}
                  onMouseLeave={() => setActiveIndex(null)}
                >
                  {chartData.map((entry, index) => {
                    const isActive = activeIndex === index;
                    const isDimmed = activeIndex !== null && !isActive;
                    return (
                      <Cell
                        key={`${entry.name}-${index}`}
                        fill={entry.color}
                        fillOpacity={isDimmed ? 0.35 : 1}
                        className="transition-all duration-200 cursor-pointer outline-none"
                      />
                    );
                  })}
                </Pie>
                <RechartsTooltip content={<CustomLeadSourceTooltip />} />
              </PieChart>
            </ChartContainer>

            {/* Center KPI Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-xl font-extrabold text-foreground leading-none tabular-nums tracking-tight">
                {activeEntry ? activeEntry.value : total}
              </span>
              <span className="text-[11px] font-medium text-muted-foreground mt-1 truncate max-w-[84px] capitalize">
                {activeEntry ? activeEntry.percentage : "Total"}
              </span>
            </div>
          </div>

          {/* Interactive Ranked Legend */}
          <div className="w-full flex-1 min-w-0 flex flex-col justify-center">
            <TooltipProvider delayDuration={150}>
              <div
                className={cn(
                  "space-y-1 min-w-0",
                  showAll && sortedSources.length > 6 && "max-h-[192px] overflow-y-auto pr-1"
                )}
              >
                {chartData.map((entry, index) => {
                  const isActive = activeIndex === index;
                  const sharePct = total > 0 ? (entry.value / total) * 100 : 0;

                  return (
                    <Tooltip key={`${entry.name}-${index}`}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(index)}
                          onMouseLeave={() => setActiveIndex(null)}
                          onFocus={() => setActiveIndex(index)}
                          onBlur={() => setActiveIndex(null)}
                          onClick={entry.isOther ? () => setShowAll(true) : undefined}
                          className={cn(
                            "w-full flex items-center justify-between gap-3 px-2 py-1.5 rounded-lg text-xs transition-colors select-none text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                            isActive ? "bg-muted/70" : "hover:bg-muted/40",
                            entry.isOther ? "cursor-pointer" : "cursor-default"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: entry.color }}
                            />
                            <span className="text-foreground font-medium truncate capitalize">
                              {entry.name}
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="hidden xl:block w-12 h-1.5 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.max(sharePct, 6)}%`,
                                  backgroundColor: entry.color,
                                }}
                              />
                            </div>
                            <span className="text-foreground font-semibold tabular-nums min-w-[1.25rem] text-right">
                              {entry.value}
                            </span>
                            <span className="text-muted-foreground font-medium tabular-nums min-w-[2.75rem] text-right">
                              {entry.percentage}
                            </span>
                          </div>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="rounded-xl px-3 py-1.5 text-xs shadow-2xl">
                        {entry.isOther && entry.groupedItems ? (
                          <div className="space-y-1">
                            <p className="font-semibold">
                              Grouped sources (click to expand)
                            </p>
                            {entry.groupedItems.map((sub) => (
                              <div key={sub.name} className="flex items-center justify-between gap-3 text-[11px]">
                                <span className="capitalize opacity-90">{sub.name}</span>
                                <span className="font-bold tabular-nums">{sub.value}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span>
                            <span className="font-bold capitalize">{entry.name}:</span>{" "}
                            {entry.value} {entry.value === 1 ? "lead" : "leads"} ({entry.percentage} of total)
                          </span>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </TooltipProvider>

            {canGroup && (
              <div className="mt-2 pt-1.5 border-t border-border/50 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setShowAll((prev) => !prev);
                    setActiveIndex(null);
                  }}
                  className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                >
                  {showAll ? "Show top 5" : `View all ${sortedSources.length} sources`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </ReportWidgetCard>
  );
};

export default React.memo(LeadSourceChart);
