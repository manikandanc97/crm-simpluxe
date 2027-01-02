import {
  formatCurrency,
  formatPercentage,
  getTenantCurrency,
  toNumber,
} from "@/lib/server/crm/formatters";
import { decryptField } from "@/lib/server/encryption";
import {
  calculateLeadConversionRate,
  calculatePeriodChange,
  calculateTargetAttainment,
  calculateWinRate,
  resolveCustomDateRange,
  startOfUtcDay,
} from "@/lib/server/insights/metrics";
import { fetchReportQueries } from "./reports/queries";
import { joinConditions, type ReportFilters } from "./reports/types";

export { joinConditions, type ReportFilters };

export async function getReportsData(
  tenantId: string,
  filters: ReportFilters = {},
  currencyOverride?: string
) {
  const currency = currencyOverride || (await getTenantCurrency(tenantId));

  const { start, endExclusive, prevStart, prevEndExclusive } =
    resolveCustomDateRange(filters.startDate, filters.endDate);
  const assignedToId = filters.assignedToId || null;
  const teamId = filters.teamId || null;
  const todayStart = startOfUtcDay(new Date());

  const [
    dealAggRows,
    leadAggRows,
    financeAggRows,
    teamPerfRows,
    activityRows,
    revenueTargetRecord,
    topCustomersData,
    recentActivitiesData,
    upcomingTasksData,
    upcomingMeetingsData,
    tenantMemberships,
  ] = await fetchReportQueries({
    tenantId,
    start,
    endExclusive,
    prevStart,
    prevEndExclusive,
    assignedToId,
    teamId,
    todayStart,
  });

  const dealSummary = dealAggRows[0];
  const leadSummary = leadAggRows[0];
  const financeSummary = financeAggRows[0];
  const activity = activityRows[0];

  const totalLeadsCount = Number(leadSummary?.total_leads || 0);
  const openLeadsCount = Number(leadSummary?.open_leads || 0);
  const convertedLeadsCount = Number(leadSummary?.converted_leads || 0);
  const leadConversionRate = calculateLeadConversionRate(
    convertedLeadsCount,
    totalLeadsCount
  );

  const openDealsCount = Number(dealSummary?.open_deals || 0);
  const wonDealsCount = Number(dealSummary?.won_deals || 0);
  const lostDealsCount = Number(dealSummary?.lost_deals || 0);
  const wonDealValue = Number(dealSummary?.won_deal_value || 0);
  const pipelineValue = Number(dealSummary?.pipeline_value || 0);
  const weightedForecast = Number(dealSummary?.weighted_forecast || 0);
  const averageDealSize = wonDealsCount > 0 ? wonDealValue / wonDealsCount : 0;
  const winRate = calculateWinRate(wonDealsCount, lostDealsCount);

  const collectedRevenue = Number(financeSummary?.collected_revenue || 0);
  const outstandingBalance = Number(financeSummary?.outstanding_balance || 0);
  const overdueBalance = Number(financeSummary?.overdue_balance || 0);
  const outstandingCount = Number(financeSummary?.outstanding_count || 0);

  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const allUsers = tenantMemberships.map((m) => ({
    ...m.user,
    memberships: [{ isOrgOwner: m.isOrgOwner, role: m.role }],
  }));

  const revenueChart = months.map((month) => ({ name: month, total: 0 }));
  for (const row of financeSummary?.monthly_collected || []) {
    const idx = Number(row.month) - 1;
    if (idx >= 0 && idx < 12) {
      revenueChart[idx].total += Number(row.total || 0);
    }
  }

  const funnel = [
    { stage: "NEW", count: Number(leadSummary?.new_count || 0), percentage: 0 },
    { stage: "CONTACTED", count: Number(leadSummary?.contacted_count || 0), percentage: 0 },
    { stage: "PROPOSAL_SENT", count: Number(leadSummary?.proposal_sent_count || 0), percentage: 0 },
    { stage: "WON", count: Number(leadSummary?.won_count || 0), percentage: 0 },
  ];

  for (let i = 0; i < funnel.length; i++) {
    if (i === 0) {
      funnel[i].percentage = funnel[i].count > 0 ? 100 : 0;
    } else {
      const previousCount = funnel[i - 1].count;
      funnel[i].percentage =
        previousCount > 0 ? Math.round((funnel[i].count / previousCount) * 100) : 0;
    }
  }

  const leadSources = (leadSummary?.lead_sources || []).map((ls) => ({
    name: ls.name || "Unknown",
    value: Number(ls.value || 0),
  }));

  const formatRoleLabel = (user: (typeof allUsers)[number]) => {
    if (user.isSuperAdmin) return "Super Admin";
    const membership = user.memberships[0];
    const roleName = membership?.role?.name?.trim();
    if (roleName) {
      return roleName
        .replace(/[_-]+/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
    if (membership?.isOrgOwner) return "Owner";
    return "Team Member";
  };

  const userById = new Map(allUsers.map((u) => [u.id, u]));
  const teamMap = new Map<
    string,
    {
      id: string;
      name: string;
      avatar: string | null;
      role: string;
      dealsClosed: number;
      lostDeals: number;
      revenueValue: number;
      prevRevenueValue: number | null;
      totalDeals: number;
    }
  >();

  for (const user of allUsers) {
    teamMap.set(user.id, {
      id: user.id,
      name: user.name || "Unknown",
      avatar: user.avatar ?? null,
      role: formatRoleLabel(user),
      dealsClosed: 0,
      lostDeals: 0,
      revenueValue: 0,
      prevRevenueValue: null,
      totalDeals: 0,
    });
  }

  const soleMemberId = allUsers.length === 1 ? allUsers[0].id : null;

  for (const row of teamPerfRows) {
    const userId = row.user_id ?? soleMemberId;
    if (!userId) continue;
    if (!teamMap.has(userId)) {
      const user = userById.get(userId);
      teamMap.set(userId, {
        id: userId,
        name: user?.name || "Unknown",
        avatar: user?.avatar ?? null,
        role: user ? formatRoleLabel(user) : "Team Member",
        dealsClosed: 0,
        lostDeals: 0,
        revenueValue: 0,
        prevRevenueValue: null,
        totalDeals: 0,
      });
    }
    const member = teamMap.get(userId)!;
    member.totalDeals += Number(row.total_deals || 0);
    member.dealsClosed += Number(row.deals_closed || 0);
    member.lostDeals += Number(row.lost_deals || 0);
    member.revenueValue += Number(row.revenue_value || 0);
    if (row.prev_revenue_value !== null && row.prev_revenue_value !== undefined) {
      member.prevRevenueValue =
        (member.prevRevenueValue ?? 0) + Number(row.prev_revenue_value);
    }
  }

  const performance = Array.from(teamMap.values())
    .map((member) => {
      const memberWinRate = calculateWinRate(member.dealsClosed, member.lostDeals);
      const trendInfo = calculatePeriodChange(
        member.revenueValue,
        member.prevRevenueValue
      );
      return {
        id: member.id,
        name: member.name,
        avatar: member.avatar,
        role: member.role,
        dealsClosed: member.dealsClosed,
        revenueValue: member.revenueValue,
        revenue: formatCurrency(member.revenueValue, currency),
        conversionRate: formatPercentage(memberWinRate, 1),
        trend: trendInfo.isAvailable ? trendInfo.change : "N/A",
        trendPositive: trendInfo.positive,
      };
    })
    .sort((a, b) => b.revenueValue - a.revenueValue);

  const topCustomersMap = new Map<
    string,
    { id: string; name: string; company: string; revenue: number }
  >();
  for (const c of topCustomersData) {
    const name = (decryptField(c.name) || c.name || "").trim();
    const company = (decryptField(c.company) || c.company || "").trim();
    const revenue = toNumber(c.revenue);
    const key = (name || company).toLowerCase().replace(/\s+/g, " ") || c.id;

    const existing = topCustomersMap.get(key);
    if (existing) {
      existing.revenue += revenue;
    } else {
      topCustomersMap.set(key, { id: c.id, name, company, revenue });
    }
  }
  const topCustomers = Array.from(topCustomersMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const recentActivities = recentActivitiesData.map((a) => ({
    id: a.id,
    action: a.action,
    description: decryptField(a.description) || a.description,
    createdAt: a.createdAt.toISOString(),
    userName: a.user?.name,
    leadName: decryptField(a.lead?.name) || a.lead?.name,
  }));

  const upcomingFollowUps = [
    ...upcomingTasksData.map((t) => ({
      id: t.id,
      title: t.title,
      type: "TASK" as const,
      date: t.dueDate!.toISOString(),
      status: t.status,
    })),
    ...upcomingMeetingsData.map((m) => ({
      id: m.id,
      title: m.title,
      type: "MEETING" as const,
      date: m.startTime.toISOString(),
      status: m.status,
    })),
  ]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, 5);

  const revenueTargetRow = revenueTargetRecord[0] ?? null;
  const targetValue = revenueTargetRow ? toNumber(revenueTargetRow.value) : 0;
  const targetActualRevenue =
    revenueTargetRow && targetValue > 0
      ? Number(revenueTargetRow.actual_revenue || 0)
      : collectedRevenue;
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

  const completedTasks = Number(activity?.completed_tasks || 0);
  const pendingTasks = Number(activity?.pending_tasks || 0);
  const salesActivities = [
    { name: "Completed Tasks", value: completedTasks },
    { name: "Pending Tasks", value: pendingTasks },
    { name: "Meetings", value: Number(activity?.meetings_count || 0) },
  ];

  const insights: Array<{ id: string; type: string; title: string; description: string }> = [];
  if (winRate > 20 && wonDealsCount > 0) {
    insights.push({
      id: "ins-1",
      type: "leads",
      title: "Strong Win Rate",
      description: `Your team is winning ${winRate.toFixed(1)}% of closed deals.`,
    });
  } else if (winRate < 10 && wonDealsCount + lostDealsCount > 0) {
    insights.push({
      id: "ins-1",
      type: "leads",
      title: "Low Win Rate",
      description: `Your closed-deal win rate is ${winRate.toFixed(1)}%. Consider reviewing lost deals.`,
    });
  }

  if (topCustomers.length > 0 && topCustomers[0].revenue > 0) {
    insights.push({
      id: "ins-2",
      type: "revenue",
      title: "Top Customer",
      description: `${topCustomers[0].name} is your top customer with ${formatCurrency(topCustomers[0].revenue, currency)} recorded revenue.`,
    });
  }

  if (performance.length > 0 && performance[0].dealsClosed > 0) {
    insights.push({
      id: "ins-3",
      type: "team",
      title: "Top Sales Rep",
      description: `${performance[0].name} leads the team with ${performance[0].dealsClosed} won deals.`,
    });
  }

  return {
    financialSummary: {
      wonDealValue,
      collectedRevenue,
      outstandingBalance,
      overdueBalance,
      outstandingCount,
      pipelineValue,
      weightedForecast,
    },
    stats: [
      { title: "Total Leads", value: totalLeadsCount.toString(), change: `${openLeadsCount} open`, positive: true },
      { title: "Open Leads", value: openLeadsCount.toString(), change: `${totalLeadsCount > 0 ? Math.round((openLeadsCount / totalLeadsCount) * 100) : 0}% of total`, positive: true },
      { title: "Lead Conversion %", value: `${leadConversionRate.toFixed(1)}%`, change: `${convertedLeadsCount} of ${totalLeadsCount} leads`, positive: leadConversionRate > 0 },
      { title: "Won Deals", value: wonDealsCount.toString(), change: `${wonDealsCount} closed won`, positive: wonDealsCount > 0 },
      { title: "Lost Deals", value: lostDealsCount.toString(), change: `${lostDealsCount} closed lost`, positive: lostDealsCount === 0 },
      { title: "Conversion %", value: `${winRate.toFixed(1)}%`, change: `${wonDealsCount} of ${wonDealsCount + lostDealsCount} closed deals`, positive: winRate > 0 },
      { title: "Revenue", value: formatCurrency(wonDealValue, currency), valueAmount: wonDealValue, change: `${wonDealsCount} deals won`, positive: wonDealValue > 0 },
      { title: "Collected Revenue", value: formatCurrency(collectedRevenue, currency), valueAmount: collectedRevenue, change: "settled payments", positive: collectedRevenue > 0 },
      { title: "Outstanding Balance", value: formatCurrency(outstandingBalance, currency), valueAmount: outstandingBalance, change: `${outstandingCount} open invoices`, positive: outstandingBalance === 0 },
      { title: "Avg Deal Size", value: formatCurrency(averageDealSize, currency), valueAmount: averageDealSize, change: "per won deal", positive: averageDealSize > 0 },
      { title: "Pipeline Value", value: formatCurrency(pipelineValue, currency), valueAmount: pipelineValue, change: `${openDealsCount} open deals`, positive: pipelineValue > 0 },
      { title: "Forecast Revenue", value: formatCurrency(weightedForecast, currency), valueAmount: weightedForecast, change: "weighted pipeline", positive: weightedForecast > 0 },
    ],
    revenueChart,
    conversionChart: [
      { name: "Won", value: wonDealsCount },
      { name: "Lost", value: lostDealsCount },
    ],
    performance,
    funnel,
    activityHeatmap: [],
    insights,
    revenueTarget,
    leadSources,
    topCustomers,
    recentActivities,
    upcomingFollowUps,
    salesActivities,
  };
}
