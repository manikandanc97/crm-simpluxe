"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import {
  useDashboardData,
  useMeetings,
  useTasks,
  useHotLeads,
  usePipeline,
} from "@/shared/hooks/use-dashboard";
import { Button } from "@/shared/ui/button";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { useCRMStore } from "@/shared/store/useCRMStore";

import WelcomeBanner from "@/features/dashboard/components/WelcomeBanner";
import { DashboardWidgetWrapper } from "@/features/dashboard/components/DashboardWidgetWrapper";
import CreateNewMenu from "@/features/dashboard/components/CreateNewMenu";
import DashboardKPIs from "@/features/dashboard/components/DashboardKPIs";
import DashboardFilterMenu from "@/features/dashboard/components/DashboardFilterMenu";
import DashboardOnboardingHub from "@/features/dashboard/components/DashboardOnboardingHub";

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
      skeletonType="chart"
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
    >
      <div className="w-full min-w-0 h-[300px] sm:h-[350px]">
        <RevenueChart data={chartData} loading={isLoading} />
      </div>
    </DashboardWidgetWrapper>
  );
};

const RevenueTargetWidget = () => {
  const { data, isLoading, isError, refetch } = useDashboardData();
  return (
    <DashboardWidgetWrapper
      id="revenueTarget"
      title="Revenue Target"
      skeletonType="donut"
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
  return <DashboardWidgetWrapper id="projectStatus" title="Project Status" skeletonType="donut" isLoading={isLoading} isError={isError} onRetry={refetch}><ProjectStatusWidgetContent /></DashboardWidgetWrapper>;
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


const DashboardPage = () => {
  const activeTimeframe = useCRMStore((state) => state.activeTimeframe);
  const setActiveTimeframe = useCRMStore((state) => state.setActiveTimeframe);

  const dashboard = useDashboardData(activeTimeframe);
  const dashboardData = dashboard.data;
  const isDashboardLoading = dashboard.isLoading;

  const isWorkspaceEmpty = useMemo(() => {
    if (!dashboardData || isDashboardLoading) return false;

    const stats = dashboardData?.stats || [];
    const totalLeadsCount = stats.find((s) => s.title === "Total Leads")?.valueAmount ?? 0;
    const totalDealsCount =
      (stats.find((s) => s.title === "Total Deals") ?? stats.find((s) => s.title === "Active Deals"))
        ?.valueAmount ?? 0;
    const revenueVal = stats.find((s) => s.title === "Revenue")?.valueAmount ?? 0;
    const activitiesCount = dashboardData?.recentActivities?.length || 0;

    return (
      totalLeadsCount === 0 &&
      totalDealsCount === 0 &&
      revenueVal === 0 &&
      activitiesCount === 0
    );
  }, [isDashboardLoading, dashboardData]);

  if (isWorkspaceEmpty) {
    return (
      <CRMPageContainer>
        <DashboardOnboardingHub />
      </CRMPageContainer>
    );
  }

  return (
    <CRMPageContainer>
      {/* Row 1: Hero Banner */}
      <WelcomeBanner />

      {/* Row 2: Timeframe & Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="crm-segment w-fit" role="group" aria-label="Dashboard timeframe">
          {(["today", "week", "month", "year"] as const).map((t) => (
            <Button
              key={t}
              variant={activeTimeframe === t ? "default" : "ghost"}
              size="sm"
              aria-pressed={activeTimeframe === t}
              onClick={() => setActiveTimeframe(t)}
              className="capitalize h-7 px-3 rounded-sm text-xs font-semibold tracking-wide transition-all"
            >
              {t}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <DashboardFilterMenu />
          <div className="hidden sm:block h-4 w-px bg-border mx-1" />
          <CreateNewMenu />
        </div>
      </div>

      {/* Row 3: Pastel KPI Grid with Real Sparklines */}
      <DashboardKPIs />

      {/* Row 4: Analytical Charts + Sticky Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4 sm:gap-5 min-w-0">
        <div className="xl:col-span-3 flex flex-col gap-4 sm:gap-5 min-w-0">
          <div className="grid grid-cols-1 gap-4 sm:gap-5 min-w-0">
            <RevenueChartWidget />
          </div>

          <FinancialOverviewWidget />

          <PipelineSummaryWidget />
        </div>

        {/* Right Sidebar (Sticky) */}
        <div className="flex flex-col gap-4 sm:gap-5 w-full xl:sticky xl:top-5 self-start">
          <RevenueTargetWidget />

          <DashboardWidgetWrapper
            id="calendarWidget"
            title="Calendar"
            skeletonType="calendar"
          >
            <CalendarWidget />
          </DashboardWidgetWrapper>
        </div>
      </div>

      {/* Row 5: Full-Width Operational Grids */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 min-w-0">
        <ProjectStatusWidget />
        <UpcomingCollectionsWidget />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 min-w-0">
        <UpcomingMeetingsWidget />
        <PendingFollowupsWidget />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 min-w-0">
        <HotLeadsWidget />
        <RecentActivitiesWidget />
      </div>
    </CRMPageContainer>
  );
};

export default DashboardPage;
