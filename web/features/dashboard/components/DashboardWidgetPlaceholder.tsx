import { CRMCard } from "@/shared/components/crm/CRMCard";
import { ChartSkeleton, DashboardWidgetSkeleton } from "@/shared/components/skeletons";
import { CardContent, CardHeader } from "@/shared/ui/card";
import { Skeleton } from "@/shared/ui/skeleton";
import { cn } from "@/shared/lib/utils";
import { DashboardRevenueChartFrame, type DashboardWidgetId } from "./DashboardLayout";

export function DashboardWidgetPlaceholder({ id }: { id: DashboardWidgetId }) {
  if (id === "calendarWidget") {
    return (
      <CRMCard noPadding hoverable={false} className="min-w-0">
        <div className="flex items-center justify-between gap-2 border-b border-border/50 px-5 py-3.5">
          <Skeleton className="h-7 w-24 min-w-0" />
          <Skeleton className="h-7 w-24 shrink-0" />
        </div>
        <div className="grid grid-cols-7 gap-1 px-4 pt-3 pb-2">
          {Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="mx-auto h-3 w-1/2" />)}
          {Array.from({ length: 35 }, (_, i) => <Skeleton key={i} className="aspect-square w-full" />)}
        </div>
        <div className="mx-5 space-y-2.5 border-t border-border/40 py-4">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-12 w-full" />
        </div>
      </CRMCard>
    );
  }

  if (id !== "revenueChart" && id !== "revenueTarget" && id !== "projectStatus" && id !== "pipelineSummary") {
    return <DashboardWidgetSkeleton rows={3} className="h-auto min-w-0" />;
  }

  const isTarget = id === "revenueTarget";
  const tint = isTarget && "opacity-25";

  const placeholder = (
    <CRMCard
      noPadding
      hoverable={false}
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-2xl",
        id === "revenueChart" && "h-full",
        isTarget && "bg-primary border-primary/20",
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-3 p-5 pb-2">
        <div className="flex min-w-0 items-center gap-3">
          <Skeleton className={cn("size-9 shrink-0 rounded-xl", tint)} />
          <div className="min-w-0 space-y-1.5">
            <Skeleton className={cn("h-4 w-28 max-w-full", tint)} />
            <Skeleton className={cn("h-3 w-24 max-w-full", tint)} />
          </div>
        </div>
        {id !== "revenueChart" && <Skeleton className={cn("h-7 w-8 shrink-0 rounded-lg", tint)} />}
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col p-5 pt-2">
        {id === "revenueChart" && <ChartSkeleton height="100%" type="area" />}
        {id === "projectStatus" && <ChartSkeleton height={220} type="donut" />}
        {isTarget && (
          <div className="space-y-4">
            <Skeleton className={cn("h-8 w-32 max-w-full", tint)} />
            <Skeleton className={cn("h-2.5 w-full rounded-full", tint)} />
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className={cn("h-16 rounded-xl", tint)} />
              <Skeleton className={cn("h-16 rounded-xl", tint)} />
            </div>
          </div>
        )}
        {id === "pipelineSummary" && (
          <div className="space-y-4">
            <Skeleton className="h-2 w-full rounded-full" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 rounded-lg" />)}
            </div>
          </div>
        )}
      </CardContent>
    </CRMCard>
  );

  return id === "revenueChart" ? <DashboardRevenueChartFrame>{placeholder}</DashboardRevenueChartFrame> : placeholder;
}
