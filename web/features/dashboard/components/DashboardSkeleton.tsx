import { CRMMetricsGrid } from "@/shared/components/crm/CRMMetricsGrid";
import { MetricCardSkeleton } from "@/shared/components/skeletons";
import { Skeleton } from "@/shared/ui/skeleton";
import { cn } from "@/shared/lib/utils";
import {
  DashboardLayout,
  DashboardToolbar,
  dashboardHeroClass,
  dashboardHeroContentClass,
  dashboardTimeframeItemClass,
} from "./DashboardLayout";
import { DashboardWidgetPlaceholder } from "./DashboardWidgetPlaceholder";

export function DashboardSkeleton() {
  return (
    <DashboardLayout
      loading
      hero={
        <div className={dashboardHeroClass} aria-hidden="true">
          <div className={dashboardHeroContentClass}>
            <div className="min-w-0 flex-1 space-y-2.5 sm:space-y-3">
              <Skeleton className="h-6 w-28 rounded-full opacity-25" />
              <div className="space-y-1">
                <Skeleton className="h-[1.25em] w-64 max-w-full text-xl opacity-25 sm:text-2xl lg:text-3xl" />
                <Skeleton className="h-[1.625em] w-full max-w-md text-xs opacity-25 sm:text-sm" />
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:gap-3">
              <Skeleton className="h-9 w-32 rounded-xl opacity-25 sm:h-10 sm:w-36" />
              <Skeleton className="h-9 w-32 rounded-xl opacity-25 sm:h-10 sm:w-36" />
            </div>
          </div>
        </div>
      }
      toolbar={
        <DashboardToolbar
          timeframe={
            <>
              <Skeleton className="h-9 w-36 rounded-md sm:hidden" aria-hidden="true" />
              <div className="hidden sm:block">
                <div className="crm-segment h-auto! w-fit max-w-full flex-wrap" aria-hidden="true">
                  {["w-20 sm:w-24", "w-24 sm:w-28", "w-[4.5rem] sm:w-20", "w-12 sm:w-14"].map((width) => (
                    <Skeleton key={width} className={cn(dashboardTimeframeItemClass, width)} />
                  ))}
                </div>
              </div>
            </>
          }
          actions={<Skeleton className="h-9 w-28" />}
        />
      }
      metrics={
        <CRMMetricsGrid className="grid-cols-2 gap-2.5 sm:gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <MetricCardSkeleton key={i} className="min-h-0 min-w-0 rounded-xl bg-card p-3.5 sm:p-5" />
          ))}
        </CRMMetricsGrid>
      }
      renderWidget={(id) => <DashboardWidgetPlaceholder key={id} id={id} />}
    />
  );
}
