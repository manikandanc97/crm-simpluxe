import { toNumber } from "@/lib/server/crm/formatters";
import prisma from "@/lib/server/prisma";

function calcChange(
  current: number,
  previous: number
): { change: string; positive: boolean } {
  if (previous === 0) {
    return {
      change: current > 0 ? "+100%" : "0%",
      positive: current >= 0,
    };
  }
  const pct = ((current - previous) / previous) * 100;
  const sign = pct >= 0 ? "+" : "";
  return { change: `${sign}${pct.toFixed(1)}%`, positive: pct >= 0 };
}

export async function getAnalyticsData(tenantId: string, filter?: string) {
  const now = new Date();
  let currentStart = new Date(now);
  currentStart.setHours(0, 0, 0, 0);
  let periodDays = 7;

  if (filter) {
    switch (filter) {
      case "Today":
        periodDays = 1;
        break;
      case "Last 7 Days":
        currentStart = new Date(now);
        currentStart.setDate(now.getDate() - 6);
        currentStart.setHours(0, 0, 0, 0);
        periodDays = 7;
        break;
      case "This Month":
        currentStart = new Date(now.getFullYear(), now.getMonth(), 1);
        periodDays = now.getDate();
        break;
      default:
        periodDays = 7;
    }
  }

  const previousStart = new Date(currentStart);
  previousStart.setDate(previousStart.getDate() - periodDays);

  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const currentYear = new Date().getFullYear();
  const startOfYear = new Date(currentYear, 0, 1);

  const [
    summaryRaw,
    stageCounts,
    revenueTargetRecord,
    sparklinesRaw,
    leadsGrowthRaw,
    revenueWonRaw,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        leads_count: number;
        prev_leads_count: number;
        tasks_count: number;
        prev_tasks_count: number;
        customers_count: number;
        prev_customers_count: number;
      }>
    >`
      SELECT
        (SELECT COUNT(*)::int FROM "Lead" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${currentStart} AND "createdAt" <= ${now}) AS leads_count,
        (SELECT COUNT(*)::int FROM "Lead" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${previousStart} AND "createdAt" < ${currentStart}) AS prev_leads_count,
        (SELECT COUNT(*)::int FROM "Task" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${currentStart} AND "createdAt" <= ${now}) AS tasks_count,
        (SELECT COUNT(*)::int FROM "Task" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${previousStart} AND "createdAt" < ${currentStart}) AS prev_tasks_count,
        (SELECT COUNT(*)::int FROM "Customer" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${currentStart} AND "createdAt" <= ${now}) AS customers_count,
        (SELECT COUNT(*)::int FROM "Customer" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${previousStart} AND "createdAt" < ${currentStart}) AS prev_customers_count
    `,

    prisma.lead.groupBy({
      by: ["stage"],
      where: { tenantId, deletedAt: null },
      _count: { id: true },
    }),

    prisma.revenueTarget.findFirst({
      where: { tenantId, isActive: true },
      orderBy: { createdAt: "desc" },
    }),

    prisma.$queryRaw<
      Array<{
        day_date: Date;
        task_count: number;
        lead_count: number;
        customer_count: number;
      }>
    >`
      SELECT
        d.day_date,
        COALESCE(t.cnt, 0)::int AS task_count,
        COALESCE(l.cnt, 0)::int AS lead_count,
        COALESCE(c.cnt, 0)::int AS customer_count
      FROM (
        SELECT generate_series(${sevenDaysAgo}::date, ${now}::date, '1 day'::interval)::date AS day_date
      ) d
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "createdAt")::date AS dd, COUNT(*) AS cnt
        FROM "Task" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "createdAt")::date
      ) t ON t.dd = d.day_date
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "createdAt")::date AS dd, COUNT(*) AS cnt
        FROM "Lead" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "createdAt")::date
      ) l ON l.dd = d.day_date
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "createdAt")::date AS dd, COUNT(*) AS cnt
        FROM "Customer" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "createdAt")::date
      ) c ON c.dd = d.day_date
      ORDER BY d.day_date ASC
    `,

    prisma.$queryRaw<Array<{ month_index: number; count: number }>>`
      SELECT
        (EXTRACT(MONTH FROM "createdAt")::int - 1) AS month_index,
        COUNT(*)::int AS count
      FROM "Lead"
      WHERE "tenantId" = ${tenantId}
        AND "deletedAt" IS NULL
        AND "createdAt" >= ${startOfYear}
      GROUP BY (EXTRACT(MONTH FROM "createdAt")::int - 1)
    `,

    prisma.$queryRaw<Array<{ month_index: number; revenue: number }>>`
      SELECT
        (EXTRACT(MONTH FROM "updatedAt")::int - 1) AS month_index,
        COALESCE(SUM("value"), 0)::float AS revenue
      FROM "Lead"
      WHERE "tenantId" = ${tenantId}
        AND "deletedAt" IS NULL
        AND "stage" = 'WON'::"LeadStage"
        AND "updatedAt" >= ${startOfYear}
      GROUP BY (EXTRACT(MONTH FROM "updatedAt")::int - 1)
    `,
  ]);

  const summary = summaryRaw[0] || {
    leads_count: 0,
    prev_leads_count: 0,
    tasks_count: 0,
    prev_tasks_count: 0,
    customers_count: 0,
    prev_customers_count: 0,
  };

  const leadsCount = Number(summary.leads_count || 0);
  const previousLeadsCount = Number(summary.prev_leads_count || 0);
  const tasksCount = Number(summary.tasks_count || 0);
  const previousTasksCount = Number(summary.prev_tasks_count || 0);
  const customersCount = Number(summary.customers_count || 0);
  const previousCustomersCount = Number(summary.prev_customers_count || 0);

  const stageMap = new Map(stageCounts.map((s) => [s.stage, s._count.id]));
  const newCount = stageMap.get("NEW") ?? 0;
  const contactedCount = stageMap.get("CONTACTED") ?? 0;
  const proposalCount = stageMap.get("PROPOSAL_SENT") ?? 0;
  const wonCount = stageMap.get("WON") ?? 0;
  const lostCount = stageMap.get("LOST") ?? 0;

  const tasksSparkline: { value: number }[] = [];
  const leadsSparkline: { value: number }[] = [];
  const customersSparkline: { value: number }[] = [];

  for (const r of sparklinesRaw) {
    tasksSparkline.push({ value: Number(r.task_count || 0) });
    leadsSparkline.push({ value: Number(r.lead_count || 0) });
    customersSparkline.push({ value: Number(r.customer_count || 0) });
  }

  const pipelineStages = [
    { stage: "New Lead", count: newCount, value: 0 },
    { stage: "Contacted", count: contactedCount, value: 0 },
    { stage: "Proposal Sent", count: proposalCount, value: 0 },
    { stage: "Won", count: wonCount, value: 0 },
  ];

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
  const leadsGrowth = months.map((month) => ({
    name: month,
    direct: 0,
    social: 0,
    referral: 0,
  }));
  for (const lg of leadsGrowthRaw) {
    if (lg.month_index >= 0 && lg.month_index < 12) {
      leadsGrowth[lg.month_index].direct = Number(lg.count || 0);
    }
  }

  const annualTarget = revenueTargetRecord ? toNumber(revenueTargetRecord.value) : 0;
  const monthlyTarget = annualTarget > 0 ? Math.round(annualTarget / 12) : 0;
  const revenueOverview = months.map((month) => ({
    name: month,
    target: monthlyTarget,
    revenue: 0,
  }));
  for (const rw of revenueWonRaw) {
    if (rw.month_index >= 0 && rw.month_index < 12) {
      revenueOverview[rw.month_index].revenue = Number(rw.revenue || 0);
    }
  }

  const totalQualified = wonCount + lostCount;
  const winRate =
    totalQualified > 0 ? Math.round((wonCount / totalQualified) * 100) : 0;

  return {
    topStats: [
      {
        title: "Total Tasks",
        value: tasksCount.toString(),
        ...calcChange(tasksCount, previousTasksCount),
        sparklineData: tasksSparkline,
      },
      {
        title: "Total Leads",
        value: leadsCount.toString(),
        ...calcChange(leadsCount, previousLeadsCount),
        sparklineData: leadsSparkline,
      },
      {
        title: "Total Customers",
        value: customersCount.toString(),
        ...calcChange(customersCount, previousCustomersCount),
        sparklineData: customersSparkline,
      },
    ],
    revenueOverview,
    leadsGrowth,
    pipelineStages,
    topAgents: [],
    customerGrowth: [],
    recentActivity: [],
    conversionStats: {
      averageRate: winRate.toString(),
      qualified: totalQualified.toString(),
      won: wonCount.toString(),
      lost: lostCount.toString(),
    },
    campaignPerformance: [],
  };
}

export async function getRevenueGrowthData(tenantId: string, filter = "Year") {
  const now = new Date();
  let startDate: Date;
  let previousStartDate: Date;
  let previousEndDate: Date;
  const endDate: Date = new Date(now);
  let groupBy: "month" | "day" = "month";

  switch (filter) {
    case "Week":
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 7);
      previousStartDate = new Date(startDate);
      previousStartDate.setDate(previousStartDate.getDate() - 7);
      previousEndDate = new Date(startDate);
      groupBy = "day";
      break;
    case "Month":
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      previousStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      previousEndDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      groupBy = "day";
      break;
    case "Quarter": {
      const currentQuarter = Math.floor(now.getMonth() / 3);
      startDate = new Date(now.getFullYear(), currentQuarter * 3, 1);
      previousStartDate = new Date(now.getFullYear(), (currentQuarter - 1) * 3, 1);
      previousEndDate = new Date(
        now.getFullYear(),
        currentQuarter * 3,
        0,
        23,
        59,
        59,
        999
      );
      groupBy = "month";
      break;
    }
    case "Year":
    default:
      startDate = new Date(now.getFullYear(), 0, 1);
      previousStartDate = new Date(now.getFullYear() - 1, 0, 1);
      previousEndDate = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
      groupBy = "month";
      break;
  }

  const [currentWonLeads, previousWonAgg, currentTotalLeads, previousTotalLeads] =
    await Promise.all([
      prisma.lead.findMany({
        where: {
          tenantId,
          stage: "WON",
          updatedAt: { gte: startDate, lte: endDate },
        },
        select: { value: true, updatedAt: true },
      }),
      prisma.lead.aggregate({
        where: {
          tenantId,
          stage: "WON",
          updatedAt: { gte: previousStartDate, lte: previousEndDate },
        },
        _sum: { value: true },
        _count: { id: true },
      }),
      prisma.lead.count({
        where: { tenantId, createdAt: { gte: startDate, lte: endDate } },
      }),
      prisma.lead.count({
        where: {
          tenantId,
          createdAt: { gte: previousStartDate, lte: previousEndDate },
        },
      }),
    ]);

  const currentRevenue = currentWonLeads.reduce(
    (sum, lead) => sum + toNumber(lead.value),
    0
  );
  const previousRevenue = toNumber(previousWonAgg._sum.value);
  const currentDeals = currentWonLeads.length;
  const previousDeals = previousWonAgg._count.id;

  const revenueGrowth =
    previousRevenue > 0
      ? ((currentRevenue - previousRevenue) / previousRevenue) * 100
      : currentRevenue > 0
        ? 100
        : 0;
  const dealsGrowth =
    previousDeals > 0
      ? ((currentDeals - previousDeals) / previousDeals) * 100
      : currentDeals > 0
        ? 100
        : 0;

  const averageDealSize = currentDeals > 0 ? currentRevenue / currentDeals : 0;
  const previousAvgDealSize =
    previousDeals > 0 ? previousRevenue / previousDeals : 0;
  const avgDealSizeGrowth =
    previousAvgDealSize > 0
      ? ((averageDealSize - previousAvgDealSize) / previousAvgDealSize) * 100
      : averageDealSize > 0
        ? 100
        : 0;

  const conversionRate =
    currentTotalLeads > 0 ? (currentDeals / currentTotalLeads) * 100 : 0;
  const previousConversionRate =
    previousTotalLeads > 0 ? (previousDeals / previousTotalLeads) * 100 : 0;
  const conversionRateGrowth =
    previousConversionRate > 0
      ? ((conversionRate - previousConversionRate) / previousConversionRate) * 100
      : conversionRate > 0
        ? 100
        : 0;

  let chartData: { name: string; value: number; deals: number }[] = [];

  if (groupBy === "month") {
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
    chartData = months.map((month) => ({ name: month, value: 0, deals: 0 }));

    for (const lead of currentWonLeads) {
      const monthIndex = new Date(lead.updatedAt).getMonth();
      chartData[monthIndex].value += toNumber(lead.value);
      chartData[monthIndex].deals += 1;
    }

    if (filter === "Quarter") {
      const currentQuarter = Math.floor(startDate.getMonth() / 3);
      chartData = chartData.slice(currentQuarter * 3, currentQuarter * 3 + 3);
    }
  } else {
    const days = Math.round(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    const dayMap = new Map<string, { name: string; value: number; deals: number }>();

    for (let i = 0; i <= days; i++) {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      const name = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      dayMap.set(d.toDateString(), { name, value: 0, deals: 0 });
    }

    for (const lead of currentWonLeads) {
      const d = new Date(lead.updatedAt).toDateString();
      const entry = dayMap.get(d);
      if (entry) {
        entry.value += toNumber(lead.value);
        entry.deals += 1;
      }
    }

    chartData = Array.from(dayMap.values());
  }

  let highestRevenue = 0;
  let bestPerformingMonth = "N/A";
  let totalChartRevenue = 0;

  for (const dataPoint of chartData) {
    totalChartRevenue += dataPoint.value;
    if (dataPoint.value > highestRevenue) {
      highestRevenue = dataPoint.value;
      bestPerformingMonth = dataPoint.name;
    }
  }

  const averageMonthlyRevenue =
    chartData.length > 0 ? totalChartRevenue / chartData.length : 0;

  return {
    monthlyRevenue: chartData,
    currentRevenue,
    previousRevenue,
    growth: Math.round(revenueGrowth * 10) / 10,
    monthlyDeals: chartData.map((d) => ({ name: d.name, deals: d.deals })),
    dealsGrowth: Math.round(dealsGrowth * 10) / 10,
    currentDeals,
    previousDeals,
    averageDealSize,
    avgDealSizeGrowth: Math.round(avgDealSizeGrowth * 10) / 10,
    conversionRate: Math.round(conversionRate * 10) / 10,
    conversionRateGrowth: Math.round(conversionRateGrowth * 10) / 10,
    highestRevenue,
    averageMonthlyRevenue,
    bestPerformingMonth,
  };
}
