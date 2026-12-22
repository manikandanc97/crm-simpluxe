"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/shared/ui/card";
import { Settings, Target } from "lucide-react";
import Link from "next/link";
import { RevenueTargetType } from "@/shared/types/report";
import { useCurrency } from "@/shared/hooks/use-currency";
import { AppIcon } from "@/shared/components/icons/app-icon";
import { Button } from "@/shared/ui/button";

interface RevenueTargetProps {
  data: RevenueTargetType | null;
}

const RevenueTarget = ({ data }: RevenueTargetProps) => {
  const { formatCurrency } = useCurrency();

  const currentRevenue = data?.revenue ?? 0;
  const targetRevenue = data?.target ?? 0;
  const hasTarget = targetRevenue > 0;
  const percentage = hasTarget ? Math.round((currentRevenue / targetRevenue) * 100) : 0;
  const remaining = hasTarget ? Math.max(0, targetRevenue - currentRevenue) : 0;
  const isOnTrack = hasTarget && percentage >= 100;

  return (
    <div className="min-w-0 h-full flex flex-col">
      <Card className="bg-card text-foreground rounded-xl border border-border shadow-xs min-w-0 h-full flex-1 flex flex-col justify-between group">
        <CardHeader className="flex flex-row items-center justify-between p-5 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-primary/10 text-primary rounded-lg flex items-center justify-center border border-primary/20 shrink-0 shadow-xs transition-transform duration-300 group-hover:scale-105">
              <AppIcon name="target" icon={Target} size={18} className="text-primary" />
            </div>
            <div>
              <CardTitle className="font-semibold text-foreground text-base tracking-tight">
                Goal Progress
              </CardTitle>
              <CardDescription className="text-muted-foreground text-xs mt-0.5">
                Revenue target progress
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5 pt-2 flex flex-col justify-between gap-5 min-w-0 flex-1">
          {!hasTarget ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center py-6 px-3 gap-3 border border-dashed border-border rounded-xl bg-muted/30">
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">No revenue target set</p>
                <p className="text-xs text-muted-foreground max-w-[240px]">
                  Configure an active revenue target to track goal attainment against actual revenue.
                </p>
              </div>
              <div className="text-xs text-muted-foreground">
                Current revenue: <span className="font-semibold text-foreground tabular-nums">{formatCurrency(currentRevenue)}</span>
              </div>
              <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                <Link href="/settings">
                  <Settings className="w-3.5 h-3.5" />
                  <span>Configure target</span>
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-4 min-w-0">
                <div className="flex items-end justify-between gap-3 min-w-0">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground mb-1">Current Revenue</p>
                    <h3 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight tabular-nums truncate">
                      {formatCurrency(currentRevenue)}
                    </h3>
                  </div>
                  <div className="text-right min-w-0">
                    <p className="text-xs font-medium text-muted-foreground mb-1">Target</p>
                    <h4 className="text-lg sm:text-xl font-semibold text-foreground/80 tracking-tight tabular-nums truncate">
                      {formatCurrency(targetRevenue)}
                    </h4>
                  </div>
                </div>

                <div className="space-y-2 min-w-0">
                  <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(percentage, 100)}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center text-xs font-medium">
                    <span className="text-foreground tabular-nums">{percentage}% achieved</span>
                    <span className={isOnTrack ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}>
                      {isOnTrack ? "Target reached" : "In progress"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 bg-muted/40 rounded-xl border border-border/60 space-y-0.5">
                  <p className="text-xs text-muted-foreground">Remaining</p>
                  <p className="text-base sm:text-lg font-semibold text-foreground tabular-nums truncate">
                    {formatCurrency(remaining)}
                  </p>
                </div>
                <div className="p-3 bg-muted/40 rounded-xl border border-border/60 space-y-0.5">
                  <p className="text-xs text-muted-foreground">Attainment</p>
                  <p className="text-base sm:text-lg font-semibold text-foreground tabular-nums truncate">
                    {data?.change || `${percentage}%`}
                  </p>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default RevenueTarget;
