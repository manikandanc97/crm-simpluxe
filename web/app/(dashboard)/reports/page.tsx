"use client";

import { EmptyState, PageEmptyState } from "@/shared/components/EmptyState";
import { useDashboardData } from "@/shared/hooks/use-dashboard";
import type { ReportsDataType } from "@/shared/types/report";
import { useState, useMemo } from "react";
import { escapeCsvValue, triggerBlobDownload } from "@/shared/utils/download";
import {
  CalendarCheck,
  CalendarRange,
  History,
  CalendarDays,
  BarChart3, 
  Download, 
  Calendar, 
  Users, 
  Target, 
  TrendingUp, 
  ChevronDown 
} from "lucide-react";
import dynamic from "next/dynamic";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { ReportsContentSkeleton } from "@/features/reports/components/ReportsSkeleton";
import { useReports } from "@/shared/hooks/use-crm";
import { useCurrency } from "@/shared/hooks/use-currency";
import { CRMMetricCard } from "@/shared/components/crm/CRMMetricCard";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { CRMPageHeader } from "@/shared/components/crm/CRMPageHeader";
import { CRMMetricsGrid } from "@/shared/components/crm/CRMMetricsGrid";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";

const RevenueChart = dynamic(() => import("@/features/reports/components/RevenueChart"));
const RevenueTarget = dynamic(() => import("@/features/reports/components/RevenueTarget"));
const LeadSourceChart = dynamic(() => import("@/features/reports/components/LeadSourceChart"));
const SalesActivities = dynamic(() => import("@/features/reports/components/SalesActivities"));
const TopCustomers = dynamic(() => import("@/features/reports/components/TopCustomers"));
const RecentActivities = dynamic(() => import("@/features/reports/components/RecentActivities"));
const UpcomingFollowUps = dynamic(() => import("@/features/reports/components/UpcomingFollowUps"));
const PerformanceTable = dynamic(() => import("@/features/reports/components/PerformanceTable"));

type PeriodKey = "all" | "today" | "this_week" | "this_month" | "this_quarter" | "this_year";

const PERIOD_LABELS: Record<PeriodKey, string> = {
  all: "All Time",
  today: "Today",
  this_week: "This Week",
  this_month: "This Month",
  this_quarter: "This Quarter",
  this_year: "This Year",
};

function getPeriodFilters(period: PeriodKey): { startDate?: string; endDate?: string } {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  if (period === "all") return {};
  if (period === "today") {
    return {
      startDate: new Date(Date.UTC(y, m, d)).toISOString(),
      endDate: new Date(Date.UTC(y, m, d + 1) - 1).toISOString(),
    };
  }
  if (period === "this_week") {
    const startOfWeek = new Date(Date.UTC(y, m, d - now.getUTCDay()));
    const endOfWeek = new Date(startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);
    return { startDate: startOfWeek.toISOString(), endDate: endOfWeek.toISOString() };
  }
  if (period === "this_month") {
    return {
      startDate: new Date(Date.UTC(y, m, 1)).toISOString(),
      endDate: new Date(Date.UTC(y, m + 1, 1) - 1).toISOString(),
    };
  }
  if (period === "this_quarter") {
    const quarterMonth = Math.floor(m / 3) * 3;
    return {
      startDate: new Date(Date.UTC(y, quarterMonth, 1)).toISOString(),
      endDate: new Date(Date.UTC(y, quarterMonth + 3, 1) - 1).toISOString(),
    };
  }
  if (period === "this_year") {
    return {
      startDate: new Date(Date.UTC(y, 0, 1)).toISOString(),
      endDate: new Date(Date.UTC(y + 1, 0, 1) - 1).toISOString(),
    };
  }
  return {};
}

function hasPeriodData(data: ReportsDataType): boolean {
  return data.stats.some((stat) => {
    const value = stat.valueAmount ?? Number.parseFloat(stat.value);
    return Number.isFinite(value) && value !== 0;
  }) ||
    data.funnel.some((stage) => stage.count > 0) ||
    data.leadSources.some((source) => source.value > 0) ||
    data.salesActivities.some((activity) => activity.value > 0) ||
    data.revenueChart.some((point) => point.total !== 0) ||
    data.recentActivities.length > 0 || data.upcomingFollowUps.length > 0 ||
    data.topCustomers.length > 0 || data.performance.some((member) => member.dealsClosed > 0 || member.revenueValue !== 0) || (data.revenueTarget?.target ?? 0) > 0;
}

const ReportsPage = () => {
  const { isHydrated, isAuthenticated, isInitializing } = useAuth();
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodKey>("this_month");
  const [filters, setFilters] = useState<{ startDate?: string; endDate?: string; assignedToId?: string }>(
    () => getPeriodFilters("this_month")
  );
  const { data, isLoading: loading, isPending, error, refetch } = useReports(filters);
  const isPeriodEmpty = Boolean(data && !hasPeriodData(data));
  const availability = useDashboardData("all", isPeriodEmpty);
  const isWorkspaceEmpty = isPeriodEmpty && availability.data?.hasWorkspaceData === false;
  const { CurrencyIcon, formatCompactCurrency } = useCurrency();

  // Handle date period selection
  const handlePeriodSelect = (period: PeriodKey) => {
    setSelectedPeriod(period);
    setFilters(getPeriodFilters(period));
    if (period === "all") {
      toast.success("Showing All Time reports");
    } else {
      toast.info(`Filtered by ${PERIOD_LABELS[period]}`);
    }
  };

  const handleDownload = () => {
    if (!data || !data.performance || data.performance.length === 0) {
      toast.error("No data available to export");
      return;
    }

    try {
      const headers = ["Team Member", "Deals Closed", "Revenue Value", "Conversion Rate"];
      const rows = data.performance.map((p) => [
        escapeCsvValue(p.name),
        escapeCsvValue(p.dealsClosed),
        escapeCsvValue(p.revenueValue),
        escapeCsvValue(p.conversionRate),
      ]);

      const csvContent = [
        headers.map((h) => escapeCsvValue(h)).join(","),
        ...rows.map((r) => r.join(",")),
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      triggerBlobDownload(
        blob,
        `CRM_Reports_${new Date().toISOString().split("T")[0]}.csv`,
      );

      toast.success("Export Successful", {
        description: "Reports data has been downloaded as a CSV.",
      });
    } catch {
      toast.error("Export Failed", { description: "An error occurred while generating the report." });
    }
  };

  // Extract the 4 canonical metrics from stats & report data
  const metricStats = useMemo(() => {
    const statsArray = data?.stats || [];

    const totalLeadsStat = statsArray.find((s) => s.title.toLowerCase().includes("total lead"));
    const wonDealsStat = statsArray.find((s) => s.title.toLowerCase().includes("won deal"));
    const revenueStat = statsArray.find((s) => s.title.toLowerCase() === "revenue");
    const conversionStat = statsArray.find((s) => s.title.toLowerCase().includes("conversion"));

    const totalLeadsVal = totalLeadsStat?.value ?? (data?.leadSources?.reduce((acc, curr) => acc + curr.value, 0) || 0);
    const wonDealsVal = wonDealsStat?.value ?? 0;
    const revenueVal = revenueStat
      ? revenueStat.valueAmount !== undefined
        ? formatCompactCurrency(revenueStat.valueAmount)
        : typeof revenueStat.value === "number"
          ? formatCompactCurrency(revenueStat.value)
          : revenueStat.value
      : formatCompactCurrency(data?.revenueTarget?.revenue || 0);
    const conversionVal = conversionStat?.value ?? "0.0%";

    return {
      totalLeads: {
        title: "Total Leads",
        value: totalLeadsVal,
        change: totalLeadsStat?.change || undefined,
        trend: (totalLeadsStat?.positive ? "up" : "neutral") as "up" | "down" | "neutral",
      },
      wonDeals: {
        title: "Won Deals",
        value: wonDealsVal,
        change: wonDealsStat?.change || undefined,
        trend: (wonDealsStat?.positive ? "up" : "neutral") as "up" | "down" | "neutral",
      },
      revenue: {
        title: "Won Deal Value",
        value: revenueVal,
        change: revenueStat?.change || undefined,
        trend: (revenueStat?.positive ? "up" : "neutral") as "up" | "down" | "neutral",
      },
      conversionRate: {
        title: "Win Rate",
        value: typeof conversionVal === "number" ? `${conversionVal}%` : conversionVal,
        change: conversionStat?.change || undefined,
        trend: (conversionStat?.positive ? "up" : "neutral") as "up" | "down" | "neutral",
      },
    };
  }, [data, formatCompactCurrency]);

  const isInitialLoading = !data && (loading || isPending || !isHydrated || !isAuthenticated || isInitializing);

  const isLoadingContent = isInitialLoading || (isPeriodEmpty && availability.isPending);

  return (
    <CRMPageContainer fillContent={isPeriodEmpty && !isLoadingContent}>
      {/* 1. Standard Page Header */}
      <CRMPageHeader
        title="Reports & Analytics"
        description="Comprehensive breakdown of your sales performance and team efficiency."
        icon={BarChart3}
        rightContent={isWorkspaceEmpty ? undefined : (
          <div className="flex w-full items-center gap-2 sm:w-auto">
            {/* Period Filter Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className="group flex-1 sm:flex-none font-semibold text-xs h-9 px-3 rounded-lg shadow-xs gap-1.5 cursor-pointer border-border/70 bg-background hover:bg-muted/50 text-foreground"
                >
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground shrink-0" />
                  <span>{PERIOD_LABELS[selectedPeriod]}</span>
                  <ChevronDown className="w-3 h-3 text-muted-foreground ml-0.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-36">
                <DropdownMenuItem onClick={() => handlePeriodSelect("this_month")}><CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />This Month</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handlePeriodSelect("today")}><CalendarCheck className="size-3.5 shrink-0" aria-hidden="true" />Today</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handlePeriodSelect("this_week")}><CalendarRange className="size-3.5 shrink-0" aria-hidden="true" />This Week</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handlePeriodSelect("this_quarter")}><CalendarRange className="size-3.5 shrink-0" aria-hidden="true" />This Quarter</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handlePeriodSelect("this_year")}><CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />This Year</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handlePeriodSelect("all")}><History className="size-3.5 shrink-0" aria-hidden="true" />All Time</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Export Button */}
            <Button
              onClick={handleDownload}
              disabled={isLoadingContent || !data}
              className="group flex-1 sm:flex-none bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs h-9 px-3.5 rounded-lg shadow-xs gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Export</span>
            </Button>
          </div>
        )}
      />

      {isLoadingContent ? (
        <ReportsContentSkeleton />
      ) : error && !data ? (
        <PageErrorState title="Reports unavailable" message={error.message} onRetry={() => void refetch()} />
      ) : isWorkspaceEmpty ? (
        <PageEmptyState
          icon={BarChart3}
          title="No reporting data yet"
          description="Sales, billing, and team activity will appear here as your workspace builds a record."
        />
      ) : isPeriodEmpty ? (
        availability.isLoadingError ? (
          <PageErrorState title="Could not check reporting history" onRetry={() => void availability.refetch()} />
        ) : (
          <EmptyState
            variant="filter"
            title="No report data for this period"
            description="Choose a different date range to see available activity."
            className="flex-1"
            secondaryAction={selectedPeriod !== "all" ? { label: "Show All Time", icon: CalendarDays, onClick: () => handlePeriodSelect("all") } : undefined}
          />
        )
      ) : (
        <>
      {/* 2. Top 4 Metric Cards */}
      <CRMMetricsGrid cols={4} className="grid-cols-2 gap-2.5 sm:gap-5">
        {/* Card 1: Total Leads */}
        <CRMMetricCard
          title={metricStats.totalLeads.title}
          value={metricStats.totalLeads.value}
          change={metricStats.totalLeads.change}
          trend={metricStats.totalLeads.trend}
          icon={Users}
          color="emerald"
          variant="tinted"
          delay={0.05}
        />

        {/* Card 2: Won Deals */}
        <CRMMetricCard
          title={metricStats.wonDeals.title}
          value={metricStats.wonDeals.value}
          change={metricStats.wonDeals.change}
          trend={metricStats.wonDeals.trend}
          icon={Target}
          color="blue"
          variant="tinted"
          delay={0.1}
        />

        {/* Card 3: Revenue */}
        <CRMMetricCard
          title={metricStats.revenue.title}
          value={metricStats.revenue.value}
          change={metricStats.revenue.change}
          trend={metricStats.revenue.trend}
          icon={CurrencyIcon}
          color="purple"
          variant="tinted"
          delay={0.15}
        />

        {/* Card 4: Conversion Rate */}
        <CRMMetricCard
          title={metricStats.conversionRate.title}
          value={metricStats.conversionRate.value}
          change={metricStats.conversionRate.change}
          trend={metricStats.conversionRate.trend}
          icon={TrendingUp}
          color="orange"
          variant="tinted"
          delay={0.2}
        />
      </CRMMetricsGrid>

      {/* 3. Main Row 2: Revenue Trend & Goal Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch min-w-0">
        <div className="lg:col-span-7 min-w-0 min-h-[350px] flex flex-col">
          <RevenueChart data={data?.revenueChart || []} />
        </div>
        <div className="lg:col-span-5 min-w-0 min-h-[350px] flex flex-col">
          <RevenueTarget data={data?.revenueTarget ?? null} />
        </div>
      </div>

      {/* 4. Row 3: Lead Sources & Sales Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch min-w-0">
        <div className="min-w-0 min-h-[296px] h-full flex flex-col">
          <LeadSourceChart data={data?.leadSources ?? []} />
        </div>
        <div className="min-w-0 min-h-[296px] h-full flex flex-col">
          <SalesActivities data={data?.salesActivities ?? []} />
        </div>
      </div>

      {/* 5. Row 4: Top Customers, Recent Activity, Upcoming Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
        <div className="min-h-[260px] flex flex-col">
          <TopCustomers data={data?.topCustomers ?? []} />
        </div>
        <div className="min-h-[260px] flex flex-col">
          <RecentActivities data={data?.recentActivities ?? []} />
        </div>
        <div className="min-h-[260px] flex flex-col">
          <UpcomingFollowUps data={data?.upcomingFollowUps ?? []} />
        </div>
      </div>

      {/* 6. Row 5: Team Performance */}
      <div className="w-full">
        <PerformanceTable performance={data?.performance || []} />
      </div>

        </>
      )}
    </CRMPageContainer>
  );
};

export default ReportsPage;

