"use client";

import { EmptyState } from "@/shared/components/EmptyState";
import React, { useMemo } from "react";
import Link from "next/link";
import { Handshake, ArrowRight, Kanban } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import { usePipeline } from "@/shared/hooks/use-dashboard";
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
    dotClass: "bg-info",
    barClass: "bg-info",
    badgeClass: "bg-info/15 text-info border-info/25",
    cardHoverClass: "hover:border-info/35",
    activeBgClass: "bg-gradient-to-br from-info/8 via-info/4 to-transparent",
    activeBorderClass: "border-info/20",
  },
  {
    key: DealStage.NEGOTIATION,
    label: "Negotiation",
    dotClass: "bg-warning",
    barClass: "bg-warning",
    badgeClass: "bg-warning/15 text-warning-foreground border-warning/30",
    cardHoverClass: "hover:border-warning/35",
    activeBgClass: "bg-gradient-to-br from-warning/8 via-warning/4 to-transparent",
    activeBorderClass: "border-warning/20",
  },
  {
    key: DealStage.WON,
    label: "Won",
    dotClass: "bg-success",
    barClass: "bg-success",
    badgeClass: "bg-success/15 text-success border-success/25",
    cardHoverClass: "hover:border-success/35",
    activeBgClass: "bg-gradient-to-br from-success/10 via-success/5 to-transparent",
    activeBorderClass: "border-success/25",
  },
  {
    key: DealStage.LOST,
    label: "Lost",
    dotClass: "bg-destructive",
    barClass: "bg-destructive",
    badgeClass: "bg-destructive/15 text-destructive border-destructive/25",
    cardHoverClass: "hover:border-destructive/35",
    activeBgClass: "bg-gradient-to-br from-destructive/8 via-destructive/4 to-transparent",
    activeBorderClass: "border-destructive/20",
  },
];

export default function PipelineSummaryWidget() {
  const { data } = usePipeline();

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
                  <CurrencyValue
                    value={totalValue}
                    className="font-semibold text-foreground/80"
                  />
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
          <EmptyState
            size="sm"
            className="flex-1"
            icon={Handshake}
            title="No deals in the pipeline"
            description="Add deals to track stage progress and revenue value."
            secondaryAction={{ label: "View deals", icon: Handshake, href: "/deals" }}
          />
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
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {stages.map((stage) => {
                const isActive = stage.count > 0;
                return (
                  <Link
                    key={stage.key}
                    href="/deals"
                    className={cn(
                      "group min-w-0 rounded-xl border p-3 sm:p-3.5 transition-all duration-200 flex flex-col justify-between gap-2.5 sm:gap-3",
                      "hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isActive
                        ? cn(stage.activeBgClass, stage.activeBorderClass, stage.cardHoverClass)
                        : "bg-muted/25 border-border/60 hover:bg-muted/40 opacity-80"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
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
                      <div className="flex items-baseline justify-between gap-1.5 sm:gap-2">
                        <p
                          className={cn(
                            "text-sm sm:text-base font-extrabold tracking-tight tabular-nums truncate",
                            isActive ? "text-foreground" : "text-muted-foreground/80"
                          )}
                        >
                          <CurrencyValue value={stage.value} />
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
