"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Kanban } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { usePipeline } from "@/shared/hooks/use-dashboard";
import { useCurrency } from "@/shared/hooks/use-currency";
import { DealStage } from "@/shared/types/pipeline";
import { cn } from "@/shared/lib/utils";

interface StageConfig {
  key: string;
  label: string;
  dotClass: string;
  barClass: string;
  badgeClass: string;
  cardHoverClass: string;
  activeBgClass: string;
  activeBorderClass: string;
}

const STAGE_ORDER: StageConfig[] = [
  {
    key: DealStage.PROPOSAL,
    label: "Proposal",
    dotClass: "bg-indigo-500",
    barClass: "bg-indigo-500",
    badgeClass: "bg-indigo-500/10 text-indigo-700 border-indigo-500/20",
    cardHoverClass: "hover:border-indigo-500/35",
    activeBgClass: "bg-gradient-to-br from-indigo-500/8 via-indigo-500/4 to-transparent",
    activeBorderClass: "border-indigo-500/20",
  },
  {
    key: DealStage.NEGOTIATION,
    label: "Negotiation",
    dotClass: "bg-amber-500",
    barClass: "bg-amber-500",
    badgeClass: "bg-amber-500/10 text-amber-700 border-amber-500/20",
    cardHoverClass: "hover:border-amber-500/35",
    activeBgClass: "bg-gradient-to-br from-amber-500/8 via-amber-500/4 to-transparent",
    activeBorderClass: "border-amber-500/20",
  },
  {
    key: DealStage.WON,
    label: "Won",
    dotClass: "bg-emerald-500",
    barClass: "bg-emerald-500",
    badgeClass: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20",
    cardHoverClass: "hover:border-emerald-500/35",
    activeBgClass: "bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent",
    activeBorderClass: "border-emerald-500/25",
  },
  {
    key: DealStage.LOST,
    label: "Lost",
    dotClass: "bg-rose-500",
    barClass: "bg-rose-500",
    badgeClass: "bg-rose-500/10 text-rose-700 border-rose-500/20",
    cardHoverClass: "hover:border-rose-500/35",
    activeBgClass: "bg-gradient-to-br from-rose-500/8 via-rose-500/4 to-transparent",
    activeBorderClass: "border-rose-500/20",
  },
];

export default function PipelineSummaryWidget() {
  const { data } = usePipeline();
  const { formatCurrency } = useCurrency();

  const { stages, totalDeals, totalValue } = useMemo(() => {
    const items = Array.isArray(data?.items) ? data.items : [];
    const grouped = new Map<string, { count: number; value: number }>();

    for (const item of items) {
      const rawStage = String(item.stage || "PROPOSAL").toUpperCase();
      const stage =
        rawStage === "NEW" || rawStage === "QUALIFIED" ? "PROPOSAL" : rawStage;
      const prev = grouped.get(stage) || { count: 0, value: 0 };
      grouped.set(stage, {
        count: prev.count + 1,
        value: prev.value + (Number(item.valueAmount) || 0),
      });
    }

    const countAll = items.length;
    const valueAll = items.reduce((sum, item) => sum + (Number(item.valueAmount) || 0), 0);

    const mapped = STAGE_ORDER.map((s) => {
      const entry = grouped.get(s.key) || { count: 0, value: 0 };
      const valueShare = valueAll > 0 ? Math.round((entry.value / valueAll) * 100) : 0;
      const countShare = countAll > 0 ? Math.round((entry.count / countAll) * 100) : 0;
      return {
        ...s,
        count: entry.count,
        value: entry.value,
        valueShare,
        countShare,
      };
    });

    return { stages: mapped, totalDeals: countAll, totalValue: valueAll };
  }, [data]);

  return (
    <Card className="bg-card border-border/80 rounded-2xl shadow-xs h-full flex flex-col overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between p-5 pb-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="inline-flex size-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 shrink-0 shadow-xs">
            <Kanban className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-base font-bold text-foreground tracking-tight truncate">
              Pipeline Summary
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5 truncate">
              {totalDeals > 0 ? (
                <span className="inline-flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-foreground/80 tabular-nums">
                    {totalDeals} deal{totalDeals === 1 ? "" : "s"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-foreground/80 tabular-nums">
                    {formatCurrency(totalValue)}
                  </span>
                  <span>total value</span>
                </span>
              ) : (
                "Stage breakdown across your deals"
              )}
            </CardDescription>
          </div>
        </div>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="h-8 px-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground shrink-0 gap-1 rounded-lg"
        >
          <Link href="/deals">
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="p-5 pt-1 flex-1 flex flex-col justify-center gap-4">
        {totalDeals === 0 ? (
          <div className="py-10 text-center border border-dashed border-border rounded-xl bg-muted/20">
            <p className="text-sm font-semibold text-foreground">No deals in pipeline</p>
            <p className="text-xs text-muted-foreground mt-1">
              Add deals to see stage distribution and total value.
            </p>
          </div>
        ) : (
          <>
            {/* Proportional stage distribution bar */}
            <div className="space-y-1.5">
              <div
                className="flex h-2 w-full overflow-hidden rounded-full bg-muted/70 gap-[2px]"
                aria-label="Pipeline stage distribution"
              >
                {stages
                  .filter((s) => s.count > 0)
                  .map((stage) => (
                    <div
                      key={stage.key}
                      title={`${stage.label}: ${stage.count} deal${stage.count === 1 ? "" : "s"} (${stage.valueShare}% of value)`}
                      className={cn(
                        "h-full first:rounded-l-full last:rounded-r-full transition-all duration-500",
                        stage.barClass
                      )}
                      style={{
                        width: `${Math.max(
                          totalValue > 0 ? (stage.value / totalValue) * 100 : (stage.count / totalDeals) * 100,
                          4
                        )}%`,
                      }}
                    />
                  ))}
              </div>
            </div>

            {/* Stage breakdown tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {stages.map((stage) => {
                const isActive = stage.count > 0;
                return (
                  <Link
                    key={stage.key}
                    href="/deals"
                    className={cn(
                      "group rounded-xl border p-3.5 transition-all duration-200 flex flex-col justify-between gap-3",
                      "hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isActive
                        ? cn(stage.activeBgClass, stage.activeBorderClass, stage.cardHoverClass)
                        : "bg-muted/25 border-border/60 hover:bg-muted/40 opacity-80"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            "size-2 rounded-full shrink-0",
                            isActive ? stage.dotClass : "bg-muted-foreground/30"
                          )}
                          aria-hidden="true"
                        />
                        <span
                          className={cn(
                            "text-xs font-semibold tracking-tight truncate",
                            isActive ? "text-foreground" : "text-muted-foreground"
                          )}
                        >
                          {stage.label}
                        </span>
                      </div>

                      <span
                        className={cn(
                          "inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums border shrink-0",
                          isActive
                            ? stage.badgeClass
                            : "bg-muted/60 text-muted-foreground border-border/60"
                        )}
                      >
                        {stage.count}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <p
                          className={cn(
                            "text-base font-extrabold tracking-tight tabular-nums truncate",
                            isActive ? "text-foreground" : "text-muted-foreground/80"
                          )}
                        >
                          {formatCurrency(stage.value)}
                        </p>
                        {isActive && (
                          <span className="text-[11px] font-semibold text-muted-foreground tabular-nums shrink-0">
                            {stage.valueShare}%
                          </span>
                        )}
                      </div>

                      <div className="h-1.5 w-full bg-muted/70 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-500",
                            isActive ? stage.barClass : "bg-transparent"
                          )}
                          style={{
                            width: isActive ? `${Math.max(stage.valueShare, 6)}%` : "0%",
                          }}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
