import type { AuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  formatPercentage,
  toNumber,
} from "@/lib/server/crm/formatters";
import {
  calculatePeriodChange,
  calculateTargetAttainment,
  calculateWinRate,
  resolvePeriodBounds,
  startOfUtcDay,
} from "@/lib/server/insights/metrics";
import prisma from "@/lib/server/prisma";
import { buildSparklineBuckets } from "./dashboard/buckets";
import { getEmployeeDashboardData } from "./dashboard/employee";
import {
  fetchDashboardQueries,
  quotationActivityTitle,
  serializeActivity,
} from "./dashboard/queries";

export { buildSparklineBuckets, getEmployeeDashboardData };

export async function getDashboardData(ctx: AuthContext, timeframe = "month") {
  const { tenantId } = ctx;
  const currency = ctx.tenantUser.tenant.currency || "INR";
  const now = new Date();
  const bounds = resolvePeriodBounds(timeframe, now);

  // When timeframe is "all", compare against an unbounded range (no previous period).
  const hasPeriod = bounds.start !== null && bounds.end !== null;
  const currentStart = bounds.start ?? new Date(Date.UTC(1970, 0, 1));
  const nextStart = bounds.end ?? new Date(Date.UTC(2100, 0, 1));
  const previousStart = bounds.prevStart ?? currentStart;
  const previousEnd = bounds.prevEnd ?? currentStart;

  const todayStart = startOfUtcDay(now);
  const historyRows = bounds.period === "all"
    ? await prisma.$queryRaw<Array<{ first_date: Date | null }>>`
        SELECT LEAST(
          COALESCE((SELECT MIN("createdAt") FROM "Deal" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL), ${now}),
          COALESCE((SELECT MIN("createdAt") FROM "Lead" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL), ${now}),
          COALESCE((SELECT MIN("paymentDate") FROM "Payment" WHERE "tenantId" = ${tenantId} AND "status" = 'SUCCESS' AND "reversedAt" IS NULL), ${now})
        ) AS first_date
      `
    : [];
  const sparklineBuckets = buildSparklineBuckets(
    bounds.period,
    bounds.start,
    now,
    historyRows[0]?.first_date
  );
  const bucketStarts = sparklineBuckets.map((b) => b.start);
  const bucketEnds = sparklineBuckets.map((b) => b.end);

  const [
    summaryRaw,
    financeRaw,
    monthlySalesRaw,
    sparklinesRaw,
    recentDeals,
    recentQuotations,
    recentCompletedTasks,
    revenueTargetData,
    projectStatusRows,
    collectionRows,
    financialRows,
    projectActivityRows,
  ] = await fetchDashboardQueries({
    ctx,
    tenantId,
    currentStart,
    nextStart,
    previousStart,
    previousEnd,
    todayStart,
    bucketStarts,
    bucketEnds,
  });

  const kpi = summaryRaw?.[0];
  const fin = financeRaw?.[0];

  const totalDeals = Number(kpi?.total_deals || 0);
  const currentPeriodDeals = Number(kpi?.current_period_deals || 0);
  const prevPeriodDeals = Number(kpi?.prev_period_deals || 0);
  const activeDeals = Number(kpi?.active_deals || 0);
  const prevActiveDeals = Number(kpi?.prev_active_deals || 0);
  const pipelineValue = Number(kpi?.pipeline_value || 0);
  const weightedForecast = Number(kpi?.weighted_forecast || 0);

  const wonDealsTotal = Number(kpi?.won_deals_total || 0);
  const lostDealsTotal = Number(kpi?.lost_deals_total || 0);
  const currentWonDeals = Number(kpi?.current_won_deals || 0);
  const currentLostDeals = Number(kpi?.current_lost_deals || 0);
  const prevWonDeals = Number(kpi?.prev_won_deals || 0);
  const prevLostDeals = Number(kpi?.prev_lost_deals || 0);

  const currentPeriodWonValue = Number(kpi?.current_period_won_value || 0);
  const prevPeriodWonValue = Number(kpi?.prev_period_won_value || 0);
  const totalWonValue = Number(kpi?.total_won_value || 0);

  const collectedTotal = Number(fin?.collected_total || 0);
  const collectedPeriod = Number(fin?.collected_period || 0);
  const collectedPrevPeriod = Number(fin?.collected_prev_period || 0);
  const outstandingBalance = Number(fin?.outstanding_balance || 0);
  const overdueBalance = Number(fin?.overdue_balance || 0);
  const outstandingCount = Number(fin?.outstanding_count || 0);

  const totalLeads = Number(kpi?.total_leads || 0);
  const currentPeriodLeads = Number(kpi?.current_period_leads || 0);
  const prevPeriodLeads = Number(kpi?.prev_period_leads || 0);

  const currentPeriodCustomers = Number(kpi?.current_period_customers || 0);
  const prevPeriodCustomers = Number(kpi?.prev_period_customers || 0);

  const pendingTasksTotal = Number(kpi?.pending_tasks_total || 0);
  const currentPeriodPendingTasks = Number(kpi?.current_period_pending_tasks || 0);
  const prevPeriodPendingTasks = Number(kpi?.prev_period_pending_tasks || 0);

  // Win Rate = Won / (Won + Lost) on closed deals only.
  const winRate = hasPeriod
    ? calculateWinRate(currentWonDeals, currentLostDeals)
    : calculateWinRate(wonDealsTotal, lostDealsTotal);
  const prevWinRate =
    hasPeriod && prevWonDeals + prevLostDeals > 0
      ? calculateWinRate(prevWonDeals, prevLostDeals)
      : null;

  const sparklineDeals: { value: number }[] = [];
  const sparklineActiveDeals: { value: number }[] = [];
  const sparklineRevenue: { value: number }[] = [];
  const sparklineLeads: { value: number }[] = [];
  const sparklineWinRate: { value: number }[] = [];

  if (Array.isArray(sparklinesRaw) && sparklinesRaw.length > 0) {
    for (const row of sparklinesRaw) {
      sparklineDeals.push({ value: Number(row.deals_cum || 0) });
      sparklineActiveDeals.push({ value: Number(row.active_deals_count || 0) });
      sparklineRevenue.push({ value: Number(row.revenue_cum || 0) });
      sparklineLeads.push({ value: Number(row.leads_cum || 0) });
      sparklineWinRate.push({
        value: Number(
          calculateWinRate(Number(row.won_cum || 0), Number(row.lost_cum || 0)).toFixed(1)
        ),
      });
    }
  } else {
    for (let i = 0; i < sparklineBuckets.length; i++) {
      sparklineDeals.push({ value: 0 });
      sparklineActiveDeals.push({ value: 0 });
      sparklineRevenue.push({ value: 0 });
      sparklineLeads.push({ value: 0 });
      sparklineWinRate.push({ value: 0 });
    }
  }

  // Display period won deal value when a period is active; total won value for "all".
  const wonDealDisplayValue = hasPeriod ? currentPeriodWonValue : totalWonValue;

  const stats = [
    {
      title: "Revenue",
      metricKey: "wonDealValue",
      value: formatCurrency(wonDealDisplayValue, currency),
      valueAmount: wonDealDisplayValue,
      sparklineData: sparklineRevenue,
      ...calculatePeriodChange(
        currentPeriodWonValue,
        hasPeriod ? prevPeriodWonValue : null
      ),
    },
    {
      title: "Total Leads",
      metricKey: "totalLeads",
      value: (hasPeriod ? currentPeriodLeads : totalLeads).toLocaleString("en-US"),
      valueAmount: hasPeriod ? currentPeriodLeads : totalLeads,
      sparklineData: sparklineLeads,
      ...calculatePeriodChange(
        currentPeriodLeads,
        hasPeriod ? prevPeriodLeads : null
      ),
    },
    {
      title: "Active Deals",
      metricKey: "activeDeals",
      value: `${activeDeals} Deals`,
      valueAmount: activeDeals,
      sparklineData: sparklineActiveDeals,
      ...calculatePeriodChange(activeDeals, hasPeriod ? prevActiveDeals : null),
    },
    {
      title: "Win Rate",
      metricKey: "winRate",
      value: formatPercentage(winRate, 1),
      valueAmount: Number(winRate.toFixed(1)),
      sparklineData: sparklineWinRate,
      ...calculatePeriodChange(winRate, prevWinRate),
    },
    {
      title: "Total Deals",
      metricKey: "totalDeals",
      value: (hasPeriod ? currentPeriodDeals : totalDeals).toLocaleString("en-US"),
      valueAmount: hasPeriod ? currentPeriodDeals : totalDeals,
      sparklineData: sparklineDeals,
      ...calculatePeriodChange(
        currentPeriodDeals,
        hasPeriod ? prevPeriodDeals : null
      ),
    },
    {
      title: "New Customers",
      metricKey: "newCustomers",
      value: currentPeriodCustomers.toLocaleString("en-US"),
      valueAmount: currentPeriodCustomers,
      ...calculatePeriodChange(
        currentPeriodCustomers,
        hasPeriod ? prevPeriodCustomers : null
      ),
    },
    {
      title: "Pending Tasks",
      metricKey: "pendingTasks",
      value: pendingTasksTotal.toLocaleString("en-US"),
      valueAmount: pendingTasksTotal,
      ...calculatePeriodChange(
        currentPeriodPendingTasks,
        hasPeriod ? prevPeriodPendingTasks : null
      ),
    },
  ];

  const quotationActivities = recentQuotations.map((quotation) => ({
    id: `quote-${quotation.id}`,
    title: quotationActivityTitle(quotation),
    time: quotation.createdAt,
  }));
  const recentActivities = [
    ...recentDeals.map((d) => ({
      id: `deal-${d.id}`,
      title: `New deal: ${d.name}`,
      time: d.createdAt,
    })),
    ...quotationActivities,
    ...recentCompletedTasks.map((t) => ({
      id: `task-${t.id}`,
      title: `Completed: ${t.title}`,
      time: t.updatedAt,
    })),
  ]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, 5);

  const salesChartData = sparklineBuckets.map((bucket) => ({
    name: bucket.start.toLocaleDateString(
      "en-US",
      bounds.period === "1m"
        ? { month: "short", day: "numeric", timeZone: "UTC" }
        : { month: "short", year: "2-digit", timeZone: "UTC" }
    ),
    total: 0,
  }));
  for (const row of monthlySalesRaw) {
    const index = Number(row.idx) - 1;
    if (index >= 0 && index < salesChartData.length) {
      salesChartData[index].total = Number(row.total || 0);
    }
  }

  // Align target revenue with the active RevenueTarget date window.
  const revenueTargetRow = revenueTargetData[0] ?? null;
  const targetValue = revenueTargetRow ? toNumber(revenueTargetRow.value) : 0;
  const targetActualRevenue =
    revenueTargetRow && targetValue > 0
      ? Number(revenueTargetRow.actual_revenue || 0)
      : collectedPeriod;
  const attainment = calculateTargetAttainment(targetActualRevenue, targetValue);
  const revenueTarget = {
    revenue: targetActualRevenue,
    target: targetValue,
    change: attainment.change,
    positive: attainment.positive,
    percentage: attainment.percentage,
    remaining: attainment.remaining,
    periodType: revenueTargetRow?.periodType ?? null,
    startDate: revenueTargetRow?.startDate?.toISOString() ?? null,
    endDate: revenueTargetRow?.endDate?.toISOString() ?? null,
  };

  const monthlyTarget = targetValue > 0 ? Math.round(targetValue / 12) : 0;
  const revenueOverview = salesChartData.map((bucket, idx) => ({
    name: bucket.name,
    target: monthlyTarget,
    revenue: salesChartData[idx].total,
  }));

  const dashboardFinancialRows = financialRows[0];
  const projectCollections = collectionRows.map((row) => ({
    ...row,
    remaining: Number(row.remaining),
    overdue: Boolean(row.due_date && row.due_date < todayStart),
  }));
  const upcomingCollections = projectCollections.filter((row) => !row.overdue).slice(0, 5);
  const overdueCollections = projectCollections.filter((row) => row.overdue).slice(0, 5);
  const combinedRecentActivities = [
    ...recentActivities,
    ...projectActivityRows.map((event) => ({
      id: `project-event-${event.id}`,
      title: event.description || event.action.replaceAll("_", " ").toLowerCase(),
      time: event.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, 5)
    .map(serializeActivity);

  // The dashboard period must not determine whether the workspace is empty.
  const hasSummaryData =
    totalDeals > 0 ||
    totalLeads > 0 ||
    totalWonValue > 0 ||
    combinedRecentActivities.length > 0 ||
    projectStatusRows.some((row) => row._count._all > 0) ||
    Boolean(revenueTargetRow) ||
    Boolean(dashboardFinancialRows?.invoiced);
  const hasWorkspaceData =
    hasSummaryData ||
    Boolean(
      (
        await prisma.$queryRaw<Array<{ has_data: boolean }>>`
          SELECT (
            EXISTS (SELECT 1 FROM "Task" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL) OR
            EXISTS (SELECT 1 FROM "Meeting" WHERE "tenantId" = ${tenantId}) OR
            EXISTS (SELECT 1 FROM "Invoice" WHERE "tenantId" = ${tenantId}) OR
            EXISTS (SELECT 1 FROM "Customer" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL) OR
            EXISTS (SELECT 1 FROM "Company" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL)
          ) AS has_data
        `
      )[0]?.has_data
    );

  return {
    period: bounds.period,
    periodLabel: bounds.label,
    hasWorkspaceData,
    stats,
    financialSummary: {
      wonDealValue: wonDealDisplayValue,
      totalWonDealValue: totalWonValue,
      collectedRevenue: hasPeriod ? collectedPeriod : collectedTotal,
      totalCollectedRevenue: collectedTotal,
      collectedGrowth: calculatePeriodChange(
        collectedPeriod,
        hasPeriod ? collectedPrevPeriod : null
      ),
      outstandingBalance,
      overdueBalance,
      outstandingCount,
      invoicedAmount: Number(dashboardFinancialRows?.invoiced ?? 0),
      unbilledAmount: Number(dashboardFinancialRows?.unbilled ?? 0),
      unbilledAmbiguousProjects: Number(dashboardFinancialRows?.ambiguous ?? 0),
      upcomingCollectionTotal: Number(dashboardFinancialRows?.upcoming_collections ?? 0),
      overdueCollectionTotal: Number(dashboardFinancialRows?.overdue_collections ?? 0),
      upcomingCollections,
      overdueCollections,
      projectStatusCounts: projectStatusRows.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      pipelineValue,
      weightedForecast,
    },
    recentActivities: combinedRecentActivities,
    recentQuotationActivities: quotationActivities.map(serializeActivity),
    salesChartData,
    activeUsers: null,
    liveTraffic: null,
    weeklyGrowth: null,
    liveTrafficGrowth: null,
    activeUsersGrowth: null,
    revenueTarget,
    revenueOverview,
  };
}
