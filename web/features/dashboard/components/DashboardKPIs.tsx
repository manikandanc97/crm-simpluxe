"use client";

import React, { useMemo } from "react";
import { Users, Target, TrendingUp } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { CRM_ROLES } from "@/shared/lib/auth/rbac/roles";
import { CRMMetricsGrid } from "@/shared/components/crm/CRMMetricsGrid";
import { useDashboardData, useLeads, usePipeline } from "@/shared/hooks/use-dashboard";
import { useCurrency } from "@/shared/hooks/use-currency";
import Link from "next/link";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/shared/ui/tooltip";
import { DashboardMetricCard } from "./DashboardMetricCard";
import EmployeeDashboardKPIs from "./EmployeeDashboardKPIs";

const TOP_KPI_IDS = ["revenue", "newLeads", "activeDeals", "winRate"];

function resolveTrend(stat?: {
  change?: string;
  positive?: boolean;
  trend?: "up" | "down" | "neutral" | "unavailable";
}): "up" | "down" | "neutral" {
  if (!stat) return "neutral";
  if (stat.trend === "unavailable") return "neutral";
  if (stat.trend) return stat.trend;
  if (
    !stat.change ||
    stat.change === "N/A" ||
    stat.change === "0.0%" ||
    stat.change === "+0.0%" ||
    stat.change === "0%"
  ) {
    return "neutral";
  }
  return stat.positive ? "up" : "down";
}

function getRealSparkline(stat?: { sparklineData?: { value: number }[] }) {
  const data = stat?.sparklineData;
  return Array.isArray(data) && data.length >= 2 ? data : undefined;
}

export default function DashboardKPIs() {
  const { access, user } = useAuth();
  const dashboardQuery = useDashboardData();
  const leadsQuery = useLeads();
  const pipelineQuery = usePipeline();
  const { formatCompactCurrency, CurrencyIcon } = useCurrency();

  const dashboardData = dashboardQuery.data;
  const leadsData = leadsQuery.data;
  const pipelineData = pipelineQuery.data;

  const dashboardStats = dashboardData?.stats || [];
  const dashboardRevenue = dashboardStats.find((s) => s.title === "Revenue");
  const dashboardLeads = dashboardStats.find((s) => s.title === "Total Leads");
  const dashboardActiveDeals = dashboardStats.find(
    (s) => s.title === "Active Deals" || s.title === "Total Deals"
  );
  const dashboardWinRate = dashboardStats.find(
    (s) => s.title === "Win Rate" || s.title === "Conversion Rate"
  );

  const pipelineActiveDeals = pipelineData?.stats?.find((s) => s.title === "Active Deals");
  const pipelineWinRate = pipelineData?.stats?.find((s) => s.title === "Win Rate");

  const dashboardLoading = dashboardQuery.isLoading;
  const dashboardError = dashboardQuery.isError;
  const leadsLoading = leadsQuery.isLoading;
  const leadsError = leadsQuery.isError;
  const pipelineLoading = pipelineQuery.isLoading;
  const pipelineError = pipelineQuery.isError;

  const kpiConfigs = useMemo(
    () => [
      {
        id: "revenue",
        title: "Won Deal Value",
        getValue: () => {
          if (dashboardError) return "Error";
          return formatCompactCurrency(dashboardRevenue?.valueAmount || 0);
        },
        getChange: () =>
          dashboardRevenue?.change && dashboardRevenue.change !== "N/A"
            ? dashboardRevenue.change
            : undefined,
        getTrend: () => resolveTrend(dashboardRevenue),
        icon: CurrencyIcon,
        color: "emerald" as const,
        sparklineData: getRealSparkline(dashboardRevenue),
        loading: dashboardLoading,
        href: "/reports",
        tooltip:
          "Total value of closed-won deals in the selected period (distinct from collected invoice payments).",
      },
      {
        id: "newLeads",
        title: "Total Leads",
        getValue: () => {
          if (dashboardError && leadsError) return "Error";
          return dashboardLeads?.value || leadsData?.summary?.total?.toLocaleString("en-US") || "0";
        },
        getChange: () =>
          dashboardLeads?.change && dashboardLeads.change !== "N/A"
            ? dashboardLeads.change
            : undefined,
        getTrend: () => resolveTrend(dashboardLeads),
        icon: Users,
        color: "purple" as const,
        sparklineData: getRealSparkline(dashboardLeads),
        loading: dashboardLoading || (!dashboardLeads && leadsLoading),
        href: "/leads",
        tooltip: "Number of leads created in the selected period.",
      },
      {
        id: "activeDeals",
        title: "Active Deals",
        getValue: () => {
          if (dashboardError && pipelineError) return "Error";
          return dashboardActiveDeals?.value || pipelineActiveDeals?.value || "0 Deals";
        },
        getChange: () => {
          const ch = dashboardActiveDeals?.change || pipelineActiveDeals?.change;
          return ch && ch !== "N/A" ? ch : undefined;
        },
        getTrend: () => resolveTrend(dashboardActiveDeals || pipelineActiveDeals),
        icon: Target,
        color: "blue" as const,
        sparklineData:
          getRealSparkline(dashboardActiveDeals) || getRealSparkline(pipelineActiveDeals),
        loading: dashboardLoading || (!dashboardActiveDeals && pipelineLoading),
        href: "/deals",
        tooltip: "Number of open deals currently in the pipeline (excludes Won and Lost).",
      },
      {
        id: "winRate",
        title: "Win Rate",
        getValue: () => {
          if (dashboardError && pipelineError) return "Error";
          return dashboardWinRate?.value || pipelineWinRate?.value || "0.0%";
        },
        getChange: () => {
          const ch = dashboardWinRate?.change || pipelineWinRate?.change;
          return ch && ch !== "N/A" ? ch : undefined;
        },
        getTrend: () => resolveTrend(dashboardWinRate || pipelineWinRate),
        icon: TrendingUp,
        color: "pink" as const,
        sparklineData:
          getRealSparkline(dashboardWinRate) || getRealSparkline(pipelineWinRate),
        loading: dashboardLoading || (!dashboardWinRate && pipelineLoading),
        href: "/reports",
        tooltip: "Won deals divided by closed deals (Won + Lost) in the selected period.",
      },
    ],
    [
      dashboardLoading,
      dashboardError,
      dashboardRevenue,
      dashboardLeads,
      dashboardActiveDeals,
      dashboardWinRate,
      leadsLoading,
      leadsError,
      leadsData,
      pipelineLoading,
      pipelineError,
      pipelineActiveDeals,
      pipelineWinRate,
      formatCompactCurrency,
      CurrencyIcon,
    ]
  );

  const isSuperAdmin = (user as { isSuperAdmin?: boolean } | null)?.isSuperAdmin;
  const accessibleKpis = useMemo(() => {
    return kpiConfigs
      .filter((kpi) => TOP_KPI_IDS.includes(kpi.id))
      .filter(
        (kpi) =>
          user?.role === CRM_ROLES.SUPER_ADMIN ||
          user?.role === CRM_ROLES.ADMIN ||
          isSuperAdmin === true ||
          access.roleName === "Super Admin" ||
          access.roleName === "Admin" ||
          access.dashboardWidgets.includes(kpi.id)
      );
  }, [kpiConfigs, access.roleName, access.dashboardWidgets, user?.role, isSuperAdmin]);

  const normalizedRole = user?.role?.toUpperCase();
  if (normalizedRole === CRM_ROLES.EMPLOYEE) {
    return <EmployeeDashboardKPIs />;
  }

  if (accessibleKpis.length === 0) {
    return (
      <div className="py-10 text-center border border-dashed border-border rounded-xl bg-card">
        <p className="text-sm text-muted-foreground font-medium">
          No dashboard metrics configured for your role.
        </p>
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={300}>
      <CRMMetricsGrid className="grid-cols-2 gap-2.5 sm:gap-4">
        {accessibleKpis.map((kpi, index) => {
          const Icon = kpi.icon;
          return (
            <Tooltip key={kpi.title}>
              <TooltipTrigger asChild>
                <Link
                  href={kpi.href}
                  className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
                >
                  <DashboardMetricCard
                    title={kpi.title}
                    value={kpi.getValue()}
                    change={kpi.getChange()}
                    trend={kpi.getTrend()}
                    icon={Icon}
                    color={kpi.color}
                    sparklineData={kpi.sparklineData}
                    delay={0.05 * (index + 1)}
                    loading={kpi.loading}
                  />
                </Link>
              </TooltipTrigger>
              <TooltipContent
                side="bottom"
                className="text-xs rounded-lg px-3 py-1.5 max-w-[240px] text-center"
              >
                {kpi.tooltip}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </CRMMetricsGrid>
    </TooltipProvider>
  );
}
