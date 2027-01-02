import { toNumber } from "@/lib/server/crm/formatters";
import {
  calculateLeadConversionRate,
  calculatePeriodChange,
  calculateWinRate,
  resolvePeriodBounds,
  startOfUtcDay,
} from "@/lib/server/insights/metrics";
import prisma from "@/lib/server/prisma";

export async function getAnalyticsData(tenantId: string, filter?: string) {
  const now = new Date();
  const bounds = resolvePeriodBounds(filter, now);
  const hasPeriod = bounds.start !== null && bounds.end !== null;
  const currentStart = bounds.start ?? new Date(Date.UTC(1970, 0, 1));
  const currentEnd = bounds.end ?? new Date(Date.UTC(2100, 0, 1));
  const previousStart = bounds.prevStart ?? currentStart;
  const previousEnd = bounds.prevEnd ?? currentStart;

  const sevenDaysAgo = startOfUtcDay(now);
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
  const todayStart = startOfUtcDay(now);
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));

  const [
    summaryRaw,
    dealStageCounts,
    leadStageCounts,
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
        (SELECT COUNT(*)::int FROM "Lead" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${currentStart} AND "createdAt" < ${currentEnd}) AS leads_count,
        (SELECT COUNT(*)::int FROM "Lead" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${previousStart} AND "createdAt" < ${previousEnd}) AS prev_leads_count,
        (SELECT COUNT(*)::int FROM "Task" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${currentStart} AND "createdAt" < ${currentEnd}) AS tasks_count,
        (SELECT COUNT(*)::int FROM "Task" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${previousStart} AND "createdAt" < ${previousEnd}) AS prev_tasks_count,
        (SELECT COUNT(*)::int FROM "Customer" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${currentStart} AND "createdAt" < ${currentEnd}) AS customers_count,
        (SELECT COUNT(*)::int FROM "Customer" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${previousStart} AND "createdAt" < ${previousEnd}) AS prev_customers_count
    `,

    prisma.deal.groupBy({
      by: ["stage"],
      where: {
        tenantId,
        deletedAt: null,
        ...(hasPeriod
          ? { createdAt: { gte: currentStart, lt: currentEnd } }
          : {}),
      },
      _count: { id: true },
      _sum: { value: true },
    }),

    prisma.lead.groupBy({
      by: ["stage"],
      where: {
        tenantId,
        deletedAt: null,
        ...(hasPeriod
          ? { createdAt: { gte: currentStart, lt: currentEnd } }
          : {}),
      },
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
        SELECT generate_series(${sevenDaysAgo}::date, ${todayStart}::date, '1 day'::interval)::date AS day_date
      ) d
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC')::date AS dd, COUNT(*) AS cnt
        FROM "Task" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC')::date
      ) t ON t.dd = d.day_date
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC')::date AS dd, COUNT(*) AS cnt
        FROM "Lead" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC')::date
      ) l ON l.dd = d.day_date
      LEFT JOIN (
        SELECT DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC')::date AS dd, COUNT(*) AS cnt
        FROM "Customer" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "createdAt" >= ${sevenDaysAgo}
        GROUP BY DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC')::date
      ) c ON c.dd = d.day_date
      ORDER BY d.day_date ASC
    `,

    prisma.$queryRaw<Array<{ month_index: number; count: number }>>`
      SELECT
        (EXTRACT(MONTH FROM ("createdAt" AT TIME ZONE 'UTC'))::int - 1) AS month_index,
        COUNT(*)::int AS count
      FROM "Lead"
      WHERE "tenantId" = ${tenantId}
        AND "deletedAt" IS NULL
        AND "createdAt" >= ${startOfYear}
      GROUP BY (EXTRACT(MONTH FROM ("createdAt" AT TIME ZONE 'UTC'))::int - 1)
    `,

    prisma.$queryRaw<Array<{ month_index: number; revenue: number }>>`
      SELECT
        (EXTRACT(MONTH FROM ("paymentDate" AT TIME ZONE 'UTC'))::int - 1) AS month_index,
        COALESCE(SUM("amount"), 0)::float AS revenue
      FROM "Payment"
      WHERE "tenantId" = ${tenantId}
        AND "status" = 'SUCCESS'
        AND "reversedAt" IS NULL
        AND "paymentDate" >= ${startOfYear}
      GROUP BY (EXTRACT(MONTH FROM ("paymentDate" AT TIME ZONE 'UTC'))::int - 1)
    `,
  ]);

  const summary = summaryRaw[0];
  const leadsCount = Number(summary?.leads_count || 0);
  const previousLeadsCount = Number(summary?.prev_leads_count || 0);
  const tasksCount = Number(summary?.tasks_count || 0);
  const previousTasksCount = Number(summary?.prev_tasks_count || 0);
  const customersCount = Number(summary?.customers_count || 0);
  const previousCustomersCount = Number(summary?.prev_customers_count || 0);

  const dealStageMap = new Map(
    dealStageCounts.map((s) => [s.stage, { count: s._count.id, value: toNumber(s._sum.value) }])
  );
  const wonCount = dealStageMap.get("WON")?.count ?? 0;
  const lostCount = dealStageMap.get("LOST")?.count ?? 0;

  const leadStageMap = new Map(leadStageCounts.map((s) => [s.stage, s._count.id]));
  const totalLeadsAll = Array.from(leadStageMap.values()).reduce((sum, n) => sum + n, 0);
  const convertedLeadCount = leadStageMap.get("WON") ?? 0;
  const leadConversionRate = calculateLeadConversionRate(convertedLeadCount, totalLeadsAll);

  const tasksSparkline: { value: number }[] = [];
  const leadsSparkline: { value: number }[] = [];
  const customersSparkline: { value: number }[] = [];

  for (const r of sparklinesRaw) {
    tasksSparkline.push({ value: Number(r.task_count || 0) });
    leadsSparkline.push({ value: Number(r.lead_count || 0) });
    customersSparkline.push({ value: Number(r.customer_count || 0) });
  }

  const proposalCount =
    (dealStageMap.get("PROPOSAL")?.count ?? 0) +
    (dealStageMap.get("NEW")?.count ?? 0) +
    (dealStageMap.get("QUALIFIED")?.count ?? 0);
  const proposalValue =
    (dealStageMap.get("PROPOSAL")?.value ?? 0) +
    (dealStageMap.get("NEW")?.value ?? 0) +
    (dealStageMap.get("QUALIFIED")?.value ?? 0);

  const pipelineStages = [
    { stage: "Proposal", count: proposalCount, value: proposalValue },
    { stage: "Negotiation", count: dealStageMap.get("NEGOTIATION")?.count ?? 0, value: dealStageMap.get("NEGOTIATION")?.value ?? 0 },
    { stage: "Won", count: wonCount, value: dealStageMap.get("WON")?.value ?? 0 },
    { stage: "Lost", count: lostCount, value: dealStageMap.get("LOST")?.value ?? 0 },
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

  const totalClosedDeals = wonCount + lostCount;
  const winRate = Math.round(calculateWinRate(wonCount, lostCount));

  return {
    topStats: [
      {
        title: "Total Tasks",
        value: tasksCount.toString(),
        ...calculatePeriodChange(tasksCount, hasPeriod ? previousTasksCount : null),
        sparklineData: tasksSparkline,
      },
      {
        title: "Total Leads",
        value: leadsCount.toString(),
        ...calculatePeriodChange(leadsCount, hasPeriod ? previousLeadsCount : null),
        sparklineData: leadsSparkline,
      },
      {
        title: "Total Customers",
        value: customersCount.toString(),
        ...calculatePeriodChange(customersCount, hasPeriod ? previousCustomersCount : null),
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
      qualified: totalClosedDeals.toString(),
      won: wonCount.toString(),
      lost: lostCount.toString(),
      leadConversionRate: leadConversionRate.toFixed(1),
    },
    campaignPerformance: [],
  };
}

export async function getRevenueGrowthData(tenantId: string, filter = "Year") {
  const now = new Date();
  const bounds = resolvePeriodBounds(filter, now);
  const isAllTime = bounds.period === "all";
  const startDate = bounds.start ?? new Date(Date.UTC(1970, 0, 1));
  const endDate = bounds.end ?? now;
  const previousStartDate = isAllTime
    ? null
    : (bounds.prevStart ?? new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1)));
  const previousEndDate = isAllTime ? null : (bounds.prevEnd ?? startDate);
  const hasPreviousPeriod = previousStartDate !== null && previousEndDate !== null;
  const groupBy: "month" | "day" =
    bounds.period === "week" || bounds.period === "7d" || bounds.period === "month"
      ? "day"
      : "month";

  const [
    paymentBucketsRaw,
    previousPaymentsAgg,
    wonDealBucketsRaw,
    previousWonAgg,
    currentLostCount,
    previousLostCount,
  ] = await Promise.all([
    groupBy === "month"
      ? prisma.$queryRaw<Array<{ bucket_key: string; total: number }>>`
          SELECT
            EXTRACT(MONTH FROM ("paymentDate" AT TIME ZONE 'UTC'))::int::text AS bucket_key,
            COALESCE(SUM("amount"), 0)::float AS total
          FROM "Payment"
          WHERE "tenantId" = ${tenantId}
            AND "status" = 'SUCCESS'
            AND "reversedAt" IS NULL
            AND "paymentDate" >= ${startDate}
            AND "paymentDate" < ${endDate}
          GROUP BY EXTRACT(MONTH FROM ("paymentDate" AT TIME ZONE 'UTC'))::int
        `
      : prisma.$queryRaw<Array<{ bucket_key: string; total: number }>>`
          SELECT
            TO_CHAR("paymentDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS bucket_key,
            COALESCE(SUM("amount"), 0)::float AS total
          FROM "Payment"
          WHERE "tenantId" = ${tenantId}
            AND "status" = 'SUCCESS'
            AND "reversedAt" IS NULL
            AND "paymentDate" >= ${startDate}
            AND "paymentDate" < ${endDate}
          GROUP BY TO_CHAR("paymentDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD')
        `,
    hasPreviousPeriod
      ? prisma.payment.aggregate({
          where: {
            tenantId,
            status: "SUCCESS",
            reversedAt: null,
            paymentDate: { gte: previousStartDate, lt: previousEndDate },
          },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    groupBy === "month"
      ? prisma.$queryRaw<Array<{ bucket_key: string; deal_count: number; total_value: number }>>`
          SELECT
            EXTRACT(MONTH FROM ("updatedAt" AT TIME ZONE 'UTC'))::int::text AS bucket_key,
            COUNT(*)::int AS deal_count,
            COALESCE(SUM("value"), 0)::float AS total_value
          FROM "Deal"
          WHERE "tenantId" = ${tenantId}
            AND "deletedAt" IS NULL
            AND "stage" = 'WON'::"DealStage"
            AND "updatedAt" >= ${startDate}
            AND "updatedAt" < ${endDate}
          GROUP BY EXTRACT(MONTH FROM ("updatedAt" AT TIME ZONE 'UTC'))::int
        `
      : prisma.$queryRaw<Array<{ bucket_key: string; deal_count: number; total_value: number }>>`
          SELECT
            TO_CHAR("updatedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS bucket_key,
            COUNT(*)::int AS deal_count,
            COALESCE(SUM("value"), 0)::float AS total_value
          FROM "Deal"
          WHERE "tenantId" = ${tenantId}
            AND "deletedAt" IS NULL
            AND "stage" = 'WON'::"DealStage"
            AND "updatedAt" >= ${startDate}
            AND "updatedAt" < ${endDate}
          GROUP BY TO_CHAR("updatedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD')
        `,
    hasPreviousPeriod
      ? prisma.deal.aggregate({
          where: {
            tenantId,
            deletedAt: null,
            stage: "WON",
            updatedAt: { gte: previousStartDate, lt: previousEndDate },
          },
          _sum: { value: true },
          _count: { id: true },
        })
      : Promise.resolve({ _sum: { value: null }, _count: { id: 0 } }),
    prisma.deal.count({
      where: {
        tenantId,
        deletedAt: null,
        stage: "LOST",
        updatedAt: { gte: startDate, lt: endDate },
      },
    }),
    hasPreviousPeriod
      ? prisma.deal.count({
          where: {
            tenantId,
            deletedAt: null,
            stage: "LOST",
            updatedAt: { gte: previousStartDate, lt: previousEndDate },
          },
        })
      : Promise.resolve(0),
  ]);

  const currentRevenue = paymentBucketsRaw.reduce(
    (sum, row) => sum + Number(row.total || 0),
    0
  );
  const previousRevenue = hasPreviousPeriod
    ? toNumber(previousPaymentsAgg._sum.amount)
    : null;
  const currentWonValue = wonDealBucketsRaw.reduce(
    (sum, row) => sum + Number(row.total_value || 0),
    0
  );
  const previousWonValue = toNumber(previousWonAgg._sum.value);
  const currentDeals = wonDealBucketsRaw.reduce(
    (sum, row) => sum + Number(row.deal_count || 0),
    0
  );
  const previousDeals = hasPreviousPeriod ? previousWonAgg._count.id : null;

  const revenueGrowthInfo = calculatePeriodChange(currentRevenue, previousRevenue);
  const dealsGrowthInfo = calculatePeriodChange(currentDeals, previousDeals);

  const averageDealSize = currentDeals > 0 ? currentWonValue / currentDeals : 0;
  const previousAvgDealSize =
    previousDeals !== null && previousDeals > 0
      ? previousWonValue / previousDeals
      : 0;
  const avgDealSizeGrowthInfo = calculatePeriodChange(
    averageDealSize,
    previousDeals !== null && previousDeals > 0 ? previousAvgDealSize : null
  );

  const winRate = calculateWinRate(currentDeals, currentLostCount);
  const previousWinRate =
    previousDeals !== null && previousDeals + previousLostCount > 0
      ? calculateWinRate(previousDeals, previousLostCount)
      : null;
  const winRateGrowthInfo = calculatePeriodChange(winRate, previousWinRate);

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

    for (const row of paymentBucketsRaw) {
      const monthIndex = Number(row.bucket_key) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        chartData[monthIndex].value += Number(row.total || 0);
      }
    }
    for (const row of wonDealBucketsRaw) {
      const monthIndex = Number(row.bucket_key) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        chartData[monthIndex].deals += Number(row.deal_count || 0);
      }
    }

    if (bounds.period === "quarter") {
      const currentQuarter = Math.floor(startDate.getUTCMonth() / 3);
      chartData = chartData.slice(currentQuarter * 3, currentQuarter * 3 + 3);
    }
  } else {
    const days = Math.max(
      1,
      Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))
    );
    const dayMap = new Map<string, { name: string; value: number; deals: number }>();

    for (let i = 0; i < days; i++) {
      const d = new Date(startDate);
      d.setUTCDate(d.getUTCDate() + i);
      const name = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      dayMap.set(d.toISOString().slice(0, 10), { name, value: 0, deals: 0 });
    }

    for (const row of paymentBucketsRaw) {
      const entry = dayMap.get(row.bucket_key);
      if (entry) {
        entry.value += Number(row.total || 0);
      }
    }
    for (const row of wonDealBucketsRaw) {
      const entry = dayMap.get(row.bucket_key);
      if (entry) {
        entry.deals += Number(row.deal_count || 0);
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
    growth: revenueGrowthInfo.pct,
    growthLabel: revenueGrowthInfo.change,
    monthlyDeals: chartData.map((d) => ({ name: d.name, deals: d.deals })),
    dealsGrowth: dealsGrowthInfo.pct,
    currentDeals,
    previousDeals,
    averageDealSize,
    avgDealSizeGrowth: avgDealSizeGrowthInfo.pct,
    conversionRate: Math.round(winRate * 10) / 10,
    conversionRateGrowth: winRateGrowthInfo.pct,
    highestRevenue,
    averageMonthlyRevenue,
    bestPerformingMonth,
  };
}
