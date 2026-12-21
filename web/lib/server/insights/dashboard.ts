import {
  calculateTrend,
  formatCurrency,
  formatPercentage,
  formatRelativeDate,
  getTenantCurrency,
  toNumber,
} from "@/lib/server/crm/formatters";
import prisma from "@/lib/server/prisma";

function getMonthRanges() {
  const now = new Date();
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const previousMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return { currentMonthStart, previousMonthStart, nextMonthStart };
}

export async function getDashboardData(
  tenantId: string,
  timeframe = "month",
  currencyOverride?: string
) {
  const currency = currencyOverride || (await getTenantCurrency(tenantId));

  const now = new Date();
  let currentStart = new Date(now);
  let nextStart = new Date(now);
  let previousStart = new Date(now);

  if (timeframe === "today") {
    currentStart.setHours(0, 0, 0, 0);
    previousStart = new Date(currentStart);
    previousStart.setDate(previousStart.getDate() - 1);
    nextStart = new Date(currentStart);
    nextStart.setDate(nextStart.getDate() + 1);
  } else if (timeframe === "week") {
    currentStart.setDate(currentStart.getDate() - currentStart.getDay());
    currentStart.setHours(0, 0, 0, 0);
    previousStart = new Date(currentStart);
    previousStart.setDate(previousStart.getDate() - 7);
    nextStart = new Date(currentStart);
    nextStart.setDate(nextStart.getDate() + 7);
  } else if (timeframe === "year") {
    currentStart = new Date(now.getFullYear(), 0, 1);
    previousStart = new Date(now.getFullYear() - 1, 0, 1);
    nextStart = new Date(now.getFullYear() + 1, 0, 1);
  } else {
    const ranges = getMonthRanges();
    currentStart = ranges.currentMonthStart;
    previousStart = ranges.previousMonthStart;
    nextStart = ranges.nextMonthStart;
  }

  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const sevenDaysAgo = new Date(todayStart);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const currentYear = new Date().getFullYear();
  const startOfCurrentYear = new Date(currentYear, 0, 1);

  const [
    summaryRaw,
    monthlySalesRaw,
    monthlyLeadRevenueRaw,
    sparklinesRaw,
    recentDeals,
    recentQuotations,
    recentCompletedTasks,
    revenueTargetData,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        total_deals: number;
        current_period_deals: number;
        prev_period_deals: number;
        active_deals: number;
        prev_active_deals: number;
        won_deals_total: number;
        lost_deals_total: number;
        total_revenue: number;
        current_period_revenue: number;
        prev_period_revenue: number;
        total_leads: number;
        current_period_leads: number;
        prev_period_leads: number;
        current_period_customers: number;
        prev_period_customers: number;
        pending_tasks_total: number;
        current_period_pending_tasks: number;
        prev_period_pending_tasks: number;
      }>
    >`
      WITH deal_stats AS (
        SELECT
          COUNT(*)::int AS total_deals,
          COUNT(*) FILTER (WHERE "createdAt" >= ${currentStart} AND "createdAt" < ${nextStart})::int AS current_period_deals,
          COUNT(*) FILTER (WHERE "createdAt" >= ${previousStart} AND "createdAt" < ${currentStart})::int AS prev_period_deals,
          COUNT(*) FILTER (WHERE "stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage"))::int AS active_deals,
          COUNT(*) FILTER (WHERE "stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage") AND "createdAt" < ${currentStart})::int AS prev_active_deals,
          COUNT(*) FILTER (WHERE "stage" = 'WON'::"DealStage")::int AS won_deals_total,
          COUNT(*) FILTER (WHERE "stage" = 'LOST'::"DealStage")::int AS lost_deals_total,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage"), 0)::float AS total_revenue,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${currentStart} AND "updatedAt" < ${nextStart}), 0)::float AS current_period_revenue,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${previousStart} AND "updatedAt" < ${currentStart}), 0)::float AS prev_period_revenue
        FROM "Deal"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      ),
      lead_stats AS (
        SELECT
          COUNT(*)::int AS total_leads,
          COUNT(*) FILTER (WHERE "createdAt" >= ${currentStart} AND "createdAt" < ${nextStart})::int AS current_period_leads,
          COUNT(*) FILTER (WHERE "createdAt" >= ${previousStart} AND "createdAt" < ${currentStart})::int AS prev_period_leads
        FROM "Lead"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      ),
      customer_stats AS (
        SELECT
          COUNT(*) FILTER (WHERE "createdAt" >= ${currentStart} AND "createdAt" < ${nextStart})::int AS current_period_customers,
          COUNT(*) FILTER (WHERE "createdAt" >= ${previousStart} AND "createdAt" < ${currentStart})::int AS prev_period_customers
        FROM "Customer"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      ),
      task_stats AS (
        SELECT
          COUNT(*) FILTER (WHERE "status" != 'COMPLETED'::"TaskStatus")::int AS pending_tasks_total,
          COUNT(*) FILTER (WHERE "status" != 'COMPLETED'::"TaskStatus" AND "createdAt" >= ${currentStart} AND "createdAt" < ${nextStart})::int AS current_period_pending_tasks,
          COUNT(*) FILTER (WHERE "status" != 'COMPLETED'::"TaskStatus" AND "createdAt" >= ${previousStart} AND "createdAt" < ${currentStart})::int AS prev_period_pending_tasks
        FROM "Task"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      )
      SELECT
        deal_stats.total_deals,
        deal_stats.current_period_deals,
        deal_stats.prev_period_deals,
        deal_stats.active_deals,
        deal_stats.prev_active_deals,
        deal_stats.won_deals_total,
        deal_stats.lost_deals_total,
        deal_stats.total_revenue,
        deal_stats.current_period_revenue,
        deal_stats.prev_period_revenue,
        lead_stats.total_leads,
        lead_stats.current_period_leads,
        lead_stats.prev_period_leads,
        customer_stats.current_period_customers,
        customer_stats.prev_period_customers,
        task_stats.pending_tasks_total,
        task_stats.current_period_pending_tasks,
        task_stats.prev_period_pending_tasks
      FROM deal_stats
      CROSS JOIN lead_stats
      CROSS JOIN customer_stats
      CROSS JOIN task_stats
    `,

    prisma.$queryRaw<Array<{ month_index: number; total: number }>>`
      SELECT
        (EXTRACT(MONTH FROM "updatedAt")::int - 1) AS month_index,
        COALESCE(SUM("value"), 0)::float AS total
      FROM "Deal"
      WHERE "tenantId" = ${tenantId}
        AND "deletedAt" IS NULL
        AND "stage" = 'WON'::"DealStage"
        AND "updatedAt" >= ${startOfCurrentYear}
      GROUP BY (EXTRACT(MONTH FROM "updatedAt")::int - 1)
    `,

    prisma.$queryRaw<Array<{ month_index: number; revenue: number }>>`
      SELECT
        (EXTRACT(MONTH FROM "updatedAt")::int - 1) AS month_index,
        COALESCE(SUM("value"), 0)::float AS revenue
      FROM "Lead"
      WHERE "tenantId" = ${tenantId}
        AND "deletedAt" IS NULL
        AND "stage" = 'WON'::"LeadStage"
        AND "updatedAt" >= ${startOfCurrentYear}
      GROUP BY (EXTRACT(MONTH FROM "updatedAt")::int - 1)
    `,

    prisma.$queryRaw<
      Array<{
        day_date: Date;
        deal_count: number;
        revenue_sum: number;
        lead_count: number;
      }>
    >`
      SELECT
        d.day_date,
        COALESCE(deals.cnt, 0)::int AS deal_count,
        COALESCE(rev.sum_val, 0)::float AS revenue_sum,
        COALESCE(leads.cnt, 0)::int AS lead_count
      FROM (
        SELECT generate_series(${sevenDaysAgo}::date, ${todayStart}::date, '1 day'::interval)::date AS day_date
      ) d
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "createdAt")::date AS dd, COUNT(*) AS cnt
        FROM "Deal"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "createdAt")::date
      ) deals ON deals.dd = d.day_date
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "updatedAt")::date AS dd, SUM("value") AS sum_val
        FROM "Deal"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "updatedAt")::date
      ) rev ON rev.dd = d.day_date
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "createdAt")::date AS dd, COUNT(*) AS cnt
        FROM "Lead"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "createdAt")::date
      ) leads ON leads.dd = d.day_date
      ORDER BY d.day_date ASC
    `,

    prisma.deal.findMany({
      where: { tenantId, deletedAt: null },
      select: { id: true, name: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),

    prisma.quotation.findMany({
      where: { tenantId, deletedAt: null },
      select: { id: true, client: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),

    prisma.task.findMany({
      where: { tenantId, deletedAt: null, status: "COMPLETED" },
      select: { id: true, title: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),

    prisma.revenueTarget.findFirst({
      where: { tenantId, isActive: true },
      orderBy: { createdAt: "desc" },
      select: { value: true },
    }),
  ]);

  const kpi = summaryRaw?.[0] || {
    total_deals: 0,
    current_period_deals: 0,
    prev_period_deals: 0,
    active_deals: 0,
    prev_active_deals: 0,
    won_deals_total: 0,
    lost_deals_total: 0,
    total_revenue: 0,
    current_period_revenue: 0,
    prev_period_revenue: 0,
    total_leads: 0,
    current_period_leads: 0,
    prev_period_leads: 0,
    current_period_customers: 0,
    prev_period_customers: 0,
    pending_tasks_total: 0,
    current_period_pending_tasks: 0,
    prev_period_pending_tasks: 0,
  };

  const totalDeals = Number(kpi.total_deals || 0);
  const currentPeriodDeals = Number(kpi.current_period_deals || 0);
  const prevPeriodDeals = Number(kpi.prev_period_deals || 0);
  const activeDeals = Number(kpi.active_deals || 0);
  const prevActiveDeals = Number(kpi.prev_active_deals || 0);
  const wonDealsTotal = Number(kpi.won_deals_total || 0);
  const lostDealsTotal = Number(kpi.lost_deals_total || 0);

  const totalRevenue = Number(kpi.total_revenue || 0);
  const currentRevenue = Number(kpi.current_period_revenue || 0);
  const previousRevenue = Number(kpi.prev_period_revenue || 0);

  const totalLeads = Number(kpi.total_leads || 0);
  const currentPeriodLeads = Number(kpi.current_period_leads || 0);
  const prevPeriodLeads = Number(kpi.prev_period_leads || 0);

  const currentPeriodCustomers = Number(kpi.current_period_customers || 0);
  const prevPeriodCustomers = Number(kpi.prev_period_customers || 0);

  const pendingTasksTotal = Number(kpi.pending_tasks_total || 0);
  const currentPeriodPendingTasks = Number(kpi.current_period_pending_tasks || 0);
  const prevPeriodPendingTasks = Number(kpi.prev_period_pending_tasks || 0);

  const totalQualified = wonDealsTotal + lostDealsTotal;
  const winRate =
    totalQualified > 0
      ? (wonDealsTotal / totalQualified) * 100
      : totalDeals > 0
        ? (wonDealsTotal / totalDeals) * 100
        : 0;

  const sparklineDeals: { value: number }[] = [];
  const sparklineRevenue: { value: number }[] = [];
  const sparklineLeads: { value: number }[] = [];

  if (Array.isArray(sparklinesRaw) && sparklinesRaw.length > 0) {
    for (const row of sparklinesRaw) {
      sparklineDeals.push({ value: Number(row.deal_count || 0) });
      sparklineRevenue.push({ value: Number(row.revenue_sum || 0) });
      sparklineLeads.push({ value: Number(row.lead_count || 0) });
    }
  } else {
    for (let i = 0; i < 7; i++) {
      sparklineDeals.push({ value: 0 });
      sparklineRevenue.push({ value: 0 });
      sparklineLeads.push({ value: 0 });
    }
  }

  const revenueDisplayValue = totalRevenue > 0 ? totalRevenue : currentRevenue;

  const stats = [
    {
      title: "Revenue",
      value: formatCurrency(revenueDisplayValue, currency),
      valueAmount: revenueDisplayValue,
      sparklineData: sparklineRevenue,
      ...calculateTrend(currentRevenue, previousRevenue),
    },
    {
      title: "Total Leads",
      value: totalLeads.toLocaleString("en-US"),
      valueAmount: totalLeads,
      sparklineData: sparklineLeads,
      ...calculateTrend(currentPeriodLeads, prevPeriodLeads),
    },
    {
      title: "Active Deals",
      value: `${activeDeals} Deals`,
      valueAmount: activeDeals,
      sparklineData: sparklineDeals,
      ...calculateTrend(activeDeals, prevActiveDeals),
    },
    {
      title: "Win Rate",
      value: formatPercentage(winRate),
      valueAmount: winRate,
      sparklineData: sparklineDeals,
      ...calculateTrend(winRate, 0),
    },
    {
      title: "Total Deals",
      value: totalDeals.toLocaleString("en-US"),
      valueAmount: totalDeals,
      sparklineData: sparklineDeals,
      ...calculateTrend(currentPeriodDeals, prevPeriodDeals),
    },
    {
      title: "New Customers",
      value: currentPeriodCustomers.toLocaleString("en-US"),
      valueAmount: currentPeriodCustomers,
      ...calculateTrend(currentPeriodCustomers, prevPeriodCustomers),
    },
    {
      title: "Pending Tasks",
      value: pendingTasksTotal.toLocaleString("en-US"),
      valueAmount: pendingTasksTotal,
      ...calculateTrend(currentPeriodPendingTasks, prevPeriodPendingTasks),
    },
  ];

  const recentActivities = [
    ...recentDeals.map((d) => ({
      id: `deal-${d.id}`,
      title: `New deal: ${d.name}`,
      time: d.createdAt,
    })),
    ...recentQuotations.map((q) => ({
      id: `quote-${q.id}`,
      title: `Quotation: ${q.client}`,
      time: q.createdAt,
    })),
    ...recentCompletedTasks.map((t) => ({
      id: `task-${t.id}`,
      title: `Completed: ${t.title}`,
      time: t.updatedAt,
    })),
  ]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, 5)
    .map((a) => ({
      ...a,
      time: formatRelativeDate(a.time, { fallback: "Just now" }),
    }));

  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const salesChartData = months.map((month) => ({ name: month, total: 0 }));
  for (const row of monthlySalesRaw) {
    const mIndex = Number(row.month_index);
    if (mIndex >= 0 && mIndex < 12) {
      salesChartData[mIndex].total = Number(row.total || 0);
    }
  }

  const targetValue = revenueTargetData ? toNumber(revenueTargetData.value) : 0;
  const targetChange = targetValue > 0 ? (currentRevenue / targetValue) * 100 : 0;
  const revenueTarget = {
    revenue: currentRevenue,
    target: targetValue,
    change: formatPercentage(targetChange / 100),
    positive: targetChange >= 100,
  };

  const monthlyTarget = targetValue > 0 ? Math.round(targetValue / 12) : 0;
  const revenueOverview = months.map((month) => ({
    name: month,
    target: monthlyTarget,
    revenue: 0,
  }));
  for (const row of monthlyLeadRevenueRaw) {
    const monthIndex = Number(row.month_index);
    if (monthIndex >= 0 && monthIndex < 12) {
      revenueOverview[monthIndex].revenue = Number(row.revenue || 0);
    }
  }

  return {
    stats,
    recentActivities,
    salesChartData,
    activeUsers: 0,
    liveTraffic: 0,
    weeklyGrowth: 0,
    liveTrafficGrowth: 0,
    activeUsersGrowth: 0,
    revenueTarget,
    revenueOverview,
  };
}

export async function getEmployeeDashboardData(tenantId: string, userId: string) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);

  const sevenDaysAgo = new Date(todayStart);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const [countsRaw, recentTasks, recentLeads] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        my_pending_tasks: number;
        my_today_meetings: number;
        my_upcoming_meetings: number;
        my_assigned_leads: number;
        my_assigned_deals: number;
      }>
    >`
      WITH task_counts AS (
        SELECT COUNT(*)::int AS my_pending_tasks
        FROM "Task"
        WHERE "tenantId" = ${tenantId}
          AND "assignedToId" = ${userId}
          AND "deletedAt" IS NULL
          AND "status" NOT IN ('COMPLETED'::"TaskStatus", 'CANCELLED'::"TaskStatus")
      ),
      meeting_counts AS (
        SELECT
          COUNT(*) FILTER (WHERE "startTime" >= ${todayStart} AND "startTime" < ${todayEnd})::int AS my_today_meetings,
          COUNT(*) FILTER (WHERE "startTime" >= ${now})::int AS my_upcoming_meetings
        FROM "Meeting"
        WHERE "tenantId" = ${tenantId}
          AND "assignedToId" = ${userId}
      ),
      lead_counts AS (
        SELECT COUNT(*)::int AS my_assigned_leads
        FROM "Lead"
        WHERE "tenantId" = ${tenantId}
          AND "assignedToId" = ${userId}
          AND "deletedAt" IS NULL
      ),
      deal_counts AS (
        SELECT COUNT(*)::int AS my_assigned_deals
        FROM "Deal"
        WHERE "tenantId" = ${tenantId}
          AND "ownerId" = ${userId}
          AND "deletedAt" IS NULL
          AND "stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage")
      )
      SELECT
        task_counts.my_pending_tasks,
        meeting_counts.my_today_meetings,
        meeting_counts.my_upcoming_meetings,
        lead_counts.my_assigned_leads,
        deal_counts.my_assigned_deals
      FROM task_counts
      CROSS JOIN meeting_counts
      CROSS JOIN lead_counts
      CROSS JOIN deal_counts
    `,

    prisma.task.findMany({
      where: {
        tenantId,
        assignedToId: userId,
        status: "COMPLETED",
        deletedAt: null,
      },
      select: { id: true, title: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),

    prisma.lead.findMany({
      where: {
        tenantId,
        assignedToId: userId,
        deletedAt: null,
        createdAt: { gte: sevenDaysAgo },
      },
      select: { id: true, name: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const counts = countsRaw?.[0] || {
    my_pending_tasks: 0,
    my_today_meetings: 0,
    my_upcoming_meetings: 0,
    my_assigned_leads: 0,
    my_assigned_deals: 0,
  };

  const recentActivities = [
    ...recentTasks.map((t) => ({
      id: `task-${t.id}`,
      title: `Completed: ${t.title}`,
      time: t.updatedAt,
      type: "task",
    })),
    ...recentLeads.map((l) => ({
      id: `lead-${l.id}`,
      title: `Lead assigned: ${l.name}`,
      time: l.createdAt,
      type: "lead",
    })),
  ]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, 5)
    .map((a) => ({
      ...a,
      time: formatRelativeDate(a.time, { fallback: "Just now" }),
    }));

  return {
    myTasks: Number(counts.my_pending_tasks || 0),
    myTodayMeetings: Number(counts.my_today_meetings || 0),
    myUpcomingMeetings: Number(counts.my_upcoming_meetings || 0),
    myLeads: Number(counts.my_assigned_leads || 0),
    myDeals: Number(counts.my_assigned_deals || 0),
    myActivities: recentTasks.length + recentLeads.length,
    recentActivities,
  };
}
