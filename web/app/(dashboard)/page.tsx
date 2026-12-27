"use client";

import { CalendarDays } from "lucide-react";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { DashboardSkeleton } from "@/features/dashboard/components/DashboardSkeleton";
import { useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  fetchHotLeads,
  fetchMeetings,
  fetchPipelineData,
  fetchTasksData,
} from "@/shared/lib/api/crm";
import {
  useDashboardData,
  useMeetings,
  useTasks,
  useHotLeads,
  usePipeline,
} from "@/shared/hooks/use-dashboard";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { useCRMStore } from "@/shared/store/useCRMStore";

import WelcomeBanner from "@/features/dashboard/components/WelcomeBanner";
import { DashboardWidgetWrapper } from "@/features/dashboard/components/DashboardWidgetWrapper";
import CreateNewMenu from "@/features/dashboard/components/CreateNewMenu";
import DashboardKPIs from "@/features/dashboard/components/DashboardKPIs";
import DashboardOnboardingHub from "@/features/dashboard/components/DashboardOnboardingHub";
import {
  DashboardLayout,
  DashboardRevenueChartFrame,
  DashboardToolbar,
  dashboardTimeframeItemClass,
  type DashboardWidgetId,
} from "@/features/dashboard/components/DashboardLayout";

const RevenueChart = dynamic(() => import("@/features/reports/components/RevenueChart"));
const RevenueTarget = dynamic(() => import("@/features/reports/components/RevenueTarget"));
const PipelineSummaryWidgetContent = dynamic(
  () => import("@/features/dashboard/components/PipelineSummaryWidget")
);
const FinancialOverviewWidgetContent = dynamic(() => import("@/features/dashboard/components/FinancialOverviewWidget"));
const ProjectStatusWidgetContent = dynamic(() => import("@/features/dashboard/components/ProjectStatusWidget"));
const UpcomingCollectionsWidgetContent = dynamic(() => import("@/features/dashboard/components/UpcomingCollectionsWidget"));
const RecentActivities = dynamic(
  () => import("@/features/dashboard/components/RecentActivities")
);
const UpcomingMeetings = dynamic(
  () => import("@/features/dashboard/components/UpcomingMeetings")
);
const HotLeads = dynamic(() => import("@/features/dashboard/components/HotLeads"));
const PendingFollowups = dynamic(
  () => import("@/features/dashboard/components/PendingFollowups")
);
const CalendarWidget = dynamic(
  () => import("@/features/dashboard/components/CalendarWidget")
);

const RevenueChartWidget = () => {
  const { data: dashboardData, isLoading, isError, refetch } = useDashboardData();

  const chartData = useMemo(() => {
    return (
      dashboardData?.revenueOverview?.map((r) => ({ name: r.name, total: r.revenue })) || []
    );
  }, [dashboardData?.revenueOverview]);

  return (
    <DashboardWidgetWrapper
      id="revenueChart"
      title="Revenue Chart"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <DashboardRevenueChartFrame>
        <RevenueChart data={chartData} loading={isLoading} />
      </DashboardRevenueChartFrame>
    </DashboardWidgetWrapper>
  );
};

const RevenueTargetWidget = () => {
  const { data, isLoading, isError, refetch } = useDashboardData();
  return (
    <DashboardWidgetWrapper
      id="revenueTarget"
      title="Revenue Target"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <RevenueTarget data={data?.revenueTarget ?? null} />
    </DashboardWidgetWrapper>
  );
};

const PipelineSummaryWidget = () => {
  const { isLoading, isError, refetch } = usePipeline();
  return (
    <DashboardWidgetWrapper
      id="pipelineSummary"
      title="Pipeline Summary"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <PipelineSummaryWidgetContent />
    </DashboardWidgetWrapper>
  );
};

const FinancialOverviewWidget = () => {
  const { isLoading, isError, refetch } = useDashboardData();
  return (
    <DashboardWidgetWrapper
      id="financialOverview"
      title="Financial Overview"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <FinancialOverviewWidgetContent />
    </DashboardWidgetWrapper>
  );
};

const ProjectStatusWidget = () => {
  const { isLoading, isError, refetch } = useDashboardData();
  return <DashboardWidgetWrapper id="projectStatus" title="Project Status" isLoading={isLoading} isError={isError} onRetry={refetch}><ProjectStatusWidgetContent /></DashboardWidgetWrapper>;
};

const UpcomingCollectionsWidget = () => {
  const { isLoading, isError, refetch } = useDashboardData();
  return <DashboardWidgetWrapper id="upcomingCollections" title="Upcoming Collections" isLoading={isLoading} isError={isError} onRetry={refetch}><UpcomingCollectionsWidgetContent /></DashboardWidgetWrapper>;
};

const UpcomingMeetingsWidget = () => {
  const { isLoading, isError, refetch } = useMeetings();
  return (
    <DashboardWidgetWrapper
      id="upcomingMeetings"
      title="Upcoming Meetings"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <UpcomingMeetings />
    </DashboardWidgetWrapper>
  );
};

const PendingFollowupsWidget = () => {
  const { isLoading, isError, refetch } = useTasks();
  return (
    <DashboardWidgetWrapper
      id="pendingFollowups"
      title="Pending Tasks"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <PendingFollowups />
    </DashboardWidgetWrapper>
  );
};

const HotLeadsWidget = () => {
  const { isLoading, isError, refetch } = useHotLeads();
  return (
    <DashboardWidgetWrapper
      id="hotLeads"
      title="Hot Leads"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <HotLeads />
    </DashboardWidgetWrapper>
  );
};

const RecentActivitiesWidget = () => {
  const { isLoading, isError, refetch } = useDashboardData();
  return (
    <DashboardWidgetWrapper
      id="recentActivities"
      title="Recent Activities"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <RecentActivities />
    </DashboardWidgetWrapper>
  );
};


const widgets: Record<DashboardWidgetId, React.ComponentType> = {
  revenueChart: RevenueChartWidget,
  financialOverview: FinancialOverviewWidget,
  pipelineSummary: PipelineSummaryWidget,
  revenueTarget: RevenueTargetWidget,
  calendarWidget: () => (
    <DashboardWidgetWrapper id="calendarWidget" title="Calendar">
      <CalendarWidget />
    </DashboardWidgetWrapper>
  ),
  projectStatus: ProjectStatusWidget,
  upcomingCollections: UpcomingCollectionsWidget,
  upcomingMeetings: UpcomingMeetingsWidget,
  pendingFollowups: PendingFollowupsWidget,
  hotLeads: HotLeadsWidget,
  recentActivities: RecentActivitiesWidget,
};

const TIMEFRAME_OPTIONS = [
  ["1m", "1 Month"],
  ["6m", "6 Months"],
  ["1y", "1 Year"],
  ["all", "All"],
] as const;

const DashboardPage = () => {
  const activeTimeframe = useCRMStore((state) => state.activeTimeframe);
  const setActiveTimeframe = useCRMStore((state) => state.setActiveTimeframe);
  const queryClient = useQueryClient();
  const { isAuthenticated, isHydrated, user } = useAuth();

  const dashboard = useDashboardData(activeTimeframe);

  // Break the dashboard load waterfall: prefetch sibling widget queries and
  // preload heavy chart/pipeline widget chunks while the dashboard request is in flight.
  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return;
    const tenantKey = user?.tenantId ?? "anon";
    const userKey = user?.id ?? "anon";

    void queryClient.prefetchQuery({
      queryKey: ["pipeline"],
      queryFn: fetchPipelineData,
      staleTime: 3 * 60 * 1000,
    });
    void queryClient.prefetchQuery({
      queryKey: ["meetings", tenantKey, userKey],
      queryFn: fetchMeetings,
      staleTime: 3 * 60 * 1000,
    });
    void queryClient.prefetchQuery({
      queryKey: ["tasks"],
      queryFn: () => fetchTasksData(),
      staleTime: 3 * 60 * 1000,
    });
    void queryClient.prefetchQuery({
      queryKey: ["hotLeads", tenantKey, userKey],
      queryFn: fetchHotLeads,
      staleTime: 3 * 60 * 1000,
    });

    void import("@/features/reports/components/RevenueChart");
    void import("@/features/dashboard/components/PipelineSummaryWidget");
  }, [isAuthenticated, isHydrated, queryClient, user?.id, user?.tenantId]);

  const dashboardData = dashboard.data;
  if (dashboard.isPending) {
    return <DashboardSkeleton />;
  }

  if (dashboard.isLoadingError) {
    return <PageErrorState title="Could not load dashboard" onRetry={() => void dashboard.refetch()} />;
  }

  const isWorkspaceEmpty = dashboardData?.hasWorkspaceData === false;

  if (isWorkspaceEmpty) {
    return (
      <CRMPageContainer fillContent>
        <DashboardOnboardingHub />
      </CRMPageContainer>
    );
  }

  return (
    <DashboardLayout
      hero={<WelcomeBanner />}
      toolbar={
        <DashboardToolbar
          timeframe={
            <>
              <div className="sm:hidden">
                <Select
                  value={activeTimeframe}
                  onValueChange={(value) => setActiveTimeframe(value as typeof activeTimeframe)}
                >
                  <SelectTrigger className="w-fit min-w-34" aria-label="Dashboard timeframe">
                    <span className="flex items-center gap-2">
                      <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
                      <SelectValue placeholder="Select timeframe" />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEFRAME_OPTIONS.map(([timeframe, label]) => (
                      <SelectItem key={timeframe} value={timeframe}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="hidden sm:block">
                <div className="crm-segment h-auto! w-fit max-w-full flex-wrap" role="group" aria-label="Dashboard timeframe">
                  {TIMEFRAME_OPTIONS.map(([timeframe, label]) => (
                    <Button
                      key={timeframe}
                      type="button"
                      variant={activeTimeframe === timeframe ? "default" : "ghost"}
                      size="sm"
                      aria-pressed={activeTimeframe === timeframe}
                      onClick={() => setActiveTimeframe(timeframe)}
                      className={dashboardTimeframeItemClass}
                    >
                      <CalendarDays aria-hidden="true" />
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </>
          }
          actions={<CreateNewMenu />}
        />
      }
      metrics={<DashboardKPIs />}
      renderWidget={(id) => {
        const Widget = widgets[id];
        return <Widget key={id} />;
      }}
    />
  );
};

export default DashboardPage;
