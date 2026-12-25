import type { ReactNode } from "react";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";

const primaryWidgets = ["revenueChart", "financialOverview", "pipelineSummary"] as const;
const sidebarWidgets = ["revenueTarget", "calendarWidget"] as const;
const operationalRows = [
  ["projectStatus", "upcomingCollections"],
  ["upcomingMeetings", "pendingFollowups"],
  ["hotLeads", "recentActivities"],
] as const;

export type DashboardWidgetId =
  | (typeof primaryWidgets)[number]
  | (typeof sidebarWidgets)[number]
  | (typeof operationalRows)[number][number];

export const dashboardTimeframeItemClass = "h-10 rounded-sm px-2 text-xs font-semibold tracking-wide sm:h-7 sm:px-3";
export const dashboardHeroClass = "relative min-h-[140px] shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0b1329] p-5 shadow-xl sm:p-6 lg:p-7";
export const dashboardHeroContentClass = "relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-center";

export function DashboardRevenueChartFrame({ children }: { children: ReactNode }) {
  return (
    <div data-slot="dashboard-revenue-chart" className="flex min-h-[340px] w-full min-w-0 shrink-0 flex-col sm:h-[360px]">
      {children}
    </div>
  );
}

export function DashboardToolbar({ timeframe, actions }: { timeframe: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
      {timeframe}
      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">{actions}</div>
    </div>
  );
}

export function DashboardLayout({
  hero,
  toolbar,
  metrics,
  renderWidget,
  loading = false,
}: {
  hero: ReactNode;
  toolbar: ReactNode;
  metrics: ReactNode;
  renderWidget: (id: DashboardWidgetId) => ReactNode;
  loading?: boolean;
}) {
  return (
    <CRMPageContainer>
      {loading && <span role="status" className="sr-only">Loading dashboard</span>}
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5" aria-busy={loading || undefined}>
        {hero}
        {toolbar}
        {metrics}

        <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
            {primaryWidgets.map(renderWidget)}
          </div>
          <div className="flex w-full min-w-0 flex-col gap-4 self-start sm:gap-5 xl:sticky xl:top-5">
            {sidebarWidgets.map(renderWidget)}
          </div>
        </div>

        {operationalRows.map((row) => (
          <div key={row[0]} className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
            {row.map(renderWidget)}
          </div>
        ))}
      </div>
    </CRMPageContainer>
  );
}
