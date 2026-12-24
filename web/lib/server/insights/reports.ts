import { Prisma } from "@prisma/client";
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
import prisma from "@/lib/server/prisma";

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  assignedToId?: string;
  teamId?: string;
  pipeline?: string;
}

interface DealSummaryRow {
  total_deals: number;
  open_deals: number;
  won_deals: number;
  lost_deals: number;
  won_deal_value: number;
  pipeline_value: number;
  weighted_forecast: number;
  monthly_revenue: Array<{ month: number; total: number }> | null;
}

interface LeadSummaryRow {
  total_leads: number;
  open_leads: number;
  converted_leads: number;
  new_count: number;
  contacted_count: number;
  proposal_sent_count: number;
  won_count: number;
  lead_sources: Array<{ name: string; value: number }> | null;
}

interface TeamPerfRow {
  user_id: string;
  total_deals: number;
  deals_closed: number;
  lost_deals: number;
  revenue_value: number;
  prev_revenue_value: number;
}

interface FinanceSummaryRow {
  collected_revenue: number;
  monthly_collected: Array<{ month: number; total: number }> | null;
  outstanding_balance: number;
  overdue_balance: number;
  outstanding_count: number;
}

interface ActivityAndTargetRow {
  completed_tasks: number;
  pending_tasks: number;
  meetings_count: number;
}

export function joinConditions(conditions: Prisma.Sql[]): Prisma.Sql {
  return conditions.length > 0 ? Prisma.join(conditions, " ") : Prisma.empty;
}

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

  const taskWhere: Prisma.TaskWhereInput = { tenantId, deletedAt: null };
  if (start || endExclusive) {
    taskWhere.createdAt = {};
    if (start) taskWhere.createdAt.gte = start;
    if (endExclusive) taskWhere.createdAt.lt = endExclusive;
  }
  if (assignedToId) taskWhere.assignedToId = assignedToId;
  if (teamId) taskWhere.teamId = teamId;

  const meetingWhere: Prisma.MeetingWhereInput = { tenantId };
  if (start || endExclusive) {
    meetingWhere.createdAt = {};
    if (start) meetingWhere.createdAt.gte = start;
    if (endExclusive) meetingWhere.createdAt.lt = endExclusive;
  }
  if (assignedToId) meetingWhere.assignedToId = assignedToId;
  if (teamId) meetingWhere.teamId = teamId;

  const leadFilterConditions = joinConditions(
    [
      ...(start ? [Prisma.sql`AND "createdAt" >= ${start}`] : []),
      ...(endExclusive ? [Prisma.sql`AND "createdAt" < ${endExclusive}`] : []),
      ...(assignedToId ? [Prisma.sql`AND "assignedToId" = ${assignedToId}`] : []),
      ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
    ]
  );

  const dealCreatedConditions = joinConditions(
    [
      ...(start ? [Prisma.sql`AND "createdAt" >= ${start}`] : []),
      ...(endExclusive ? [Prisma.sql`AND "createdAt" < ${endExclusive}`] : []),
      ...(assignedToId ? [Prisma.sql`AND "ownerId" = ${assignedToId}`] : []),
      ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
    ]
  );

  const dealOwnerConditions = joinConditions(
    [
      ...(assignedToId ? [Prisma.sql`AND "ownerId" = ${assignedToId}`] : []),
      ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
    ]
  );

  const dealClosedDateConditions = joinConditions(
    [
      ...(start ? [Prisma.sql`AND "updatedAt" >= ${start}`] : []),
      ...(endExclusive ? [Prisma.sql`AND "updatedAt" < ${endExclusive}`] : []),
    ]
  );

  const prevDealRevenueExpr =
    prevStart && prevEndExclusive
      ? Prisma.sql`COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${prevStart} AND "updatedAt" < ${prevEndExclusive}), 0)::double precision`
      : Prisma.sql`NULL::double precision`;

  const paymentDateConditions = joinConditions(
    [
      ...(start ? [Prisma.sql`AND "paymentDate" >= ${start}`] : []),
      ...(endExclusive ? [Prisma.sql`AND "paymentDate" < ${endExclusive}`] : []),
    ]
  );

  const taskConditions = joinConditions(
    [
      ...(start ? [Prisma.sql`AND "createdAt" >= ${start}`] : []),
      ...(endExclusive ? [Prisma.sql`AND "createdAt" < ${endExclusive}`] : []),
      ...(assignedToId ? [Prisma.sql`AND "assignedToId" = ${assignedToId}`] : []),
      ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
    ]
  );

  const meetingConditions = joinConditions(
    [
      ...(start ? [Prisma.sql`AND "createdAt" >= ${start}`] : []),
      ...(endExclusive ? [Prisma.sql`AND "createdAt" < ${endExclusive}`] : []),
      ...(assignedToId ? [Prisma.sql`AND "assignedToId" = ${assignedToId}`] : []),
      ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
    ]
  );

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
  ] = await Promise.all([
    prisma.$queryRaw<DealSummaryRow[]>`
      WITH open_deals AS (
        SELECT "value", COALESCE("probability", 0) AS probability
        FROM "Deal"
        WHERE "tenantId" = ${tenantId}
          AND "deletedAt" IS NULL
          AND "stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage")
          ${dealOwnerConditions}
      ),
      closed_deals AS (
        SELECT "stage", "value", "updatedAt"
        FROM "Deal"
        WHERE "tenantId" = ${tenantId}
          AND "deletedAt" IS NULL
          AND "stage" IN ('WON'::"DealStage", 'LOST'::"DealStage")
          ${dealOwnerConditions}
          ${dealClosedDateConditions}
      ),
      created_deals AS (
        SELECT COUNT(*)::int AS total_deals
        FROM "Deal"
        WHERE "tenantId" = ${tenantId}
          AND "deletedAt" IS NULL
          ${dealCreatedConditions}
      ),
      monthly AS (
        SELECT
          EXTRACT(MONTH FROM ("updatedAt" AT TIME ZONE 'UTC'))::int AS month,
          COALESCE(SUM("value"), 0)::double precision AS total
        FROM closed_deals
        WHERE "stage" = 'WON'::"DealStage"
        GROUP BY EXTRACT(MONTH FROM ("updatedAt" AT TIME ZONE 'UTC'))::int
      )
      SELECT
        (SELECT total_deals FROM created_deals) AS total_deals,
        (SELECT COUNT(*)::int FROM open_deals) AS open_deals,
        (SELECT COUNT(*)::int FROM closed_deals WHERE "stage" = 'WON'::"DealStage") AS won_deals,
        (SELECT COUNT(*)::int FROM closed_deals WHERE "stage" = 'LOST'::"DealStage") AS lost_deals,
        COALESCE((SELECT SUM("value")::double precision FROM closed_deals WHERE "stage" = 'WON'::"DealStage"), 0) AS won_deal_value,
        COALESCE((SELECT SUM("value")::double precision FROM open_deals), 0) AS pipeline_value,
        COALESCE((SELECT SUM("value" * LEAST(GREATEST(probability, 0), 100) / 100.0)::double precision FROM open_deals), 0) AS weighted_forecast,
        (SELECT jsonb_agg(jsonb_build_object('month', m.month, 'total', m.total)) FROM monthly m) AS monthly_revenue
    `,
    prisma.$queryRaw<LeadSummaryRow[]>`
      WITH filtered_leads AS (
        SELECT "stage", "source", "isConverted"
        FROM "Lead"
        WHERE "tenantId" = ${tenantId}
          AND "deletedAt" IS NULL
          ${leadFilterConditions}
      ),
      summary AS (
        SELECT
          COUNT(*)::int AS total_leads,
          COUNT(*) FILTER (WHERE "stage" NOT IN ('WON'::"LeadStage", 'LOST'::"LeadStage") AND "isConverted" = false)::int AS open_leads,
          COUNT(*) FILTER (WHERE "isConverted" = true OR "stage" = 'WON'::"LeadStage")::int AS converted_leads,
          COUNT(*) FILTER (WHERE "stage" = 'NEW'::"LeadStage")::int AS new_count,
          COUNT(*) FILTER (WHERE "stage" = 'CONTACTED'::"LeadStage")::int AS contacted_count,
          COUNT(*) FILTER (WHERE "stage" = 'PROPOSAL_SENT'::"LeadStage")::int AS proposal_sent_count,
          COUNT(*) FILTER (WHERE "stage" = 'WON'::"LeadStage")::int AS won_count
        FROM filtered_leads
      ),
      sources AS (
        SELECT
          COALESCE(NULLIF("source", ''), 'Unknown') AS name,
          COUNT(*)::int AS value
        FROM filtered_leads
        GROUP BY COALESCE(NULLIF("source", ''), 'Unknown')
        ORDER BY COUNT(*) DESC
      )
      SELECT
        summary.*,
        (SELECT jsonb_agg(jsonb_build_object('name', s.name, 'value', s.value) ORDER BY s.value DESC) FROM sources s) AS lead_sources
      FROM summary
    `,
    prisma.$queryRaw<FinanceSummaryRow[]>`
      WITH filtered_payments AS (
        SELECT "amount", "paymentDate"
        FROM "Payment"
        WHERE "tenantId" = ${tenantId}
          AND "status" = 'SUCCESS'
          AND "reversedAt" IS NULL
          ${paymentDateConditions}
      ),
      monthly_payments AS (
        SELECT
          EXTRACT(MONTH FROM ("paymentDate" AT TIME ZONE 'UTC'))::int AS month,
          COALESCE(SUM("amount"), 0)::double precision AS total
        FROM filtered_payments
        GROUP BY EXTRACT(MONTH FROM ("paymentDate" AT TIME ZONE 'UTC'))::int
      )
      SELECT
        COALESCE((SELECT SUM("amount")::double precision FROM filtered_payments), 0) AS collected_revenue,
        (SELECT jsonb_agg(jsonb_build_object('month', mp.month, 'total', mp.total)) FROM monthly_payments mp) AS monthly_collected,
        COALESCE((
          SELECT SUM("balanceAmount")::double precision
          FROM "Invoice"
          WHERE "tenantId" = ${tenantId}
            AND "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED', 'DRAFT')
            AND "balanceAmount" > 0
        ), 0) AS outstanding_balance,
        COALESCE((
          SELECT SUM("balanceAmount")::double precision
          FROM "Invoice"
          WHERE "tenantId" = ${tenantId}
            AND "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED', 'DRAFT')
            AND "dueDate" IS NOT NULL
            AND "dueDate" < ${todayStart}
            AND "balanceAmount" > 0
        ), 0) AS overdue_balance,
        COALESCE((
          SELECT COUNT(*)::int
          FROM "Invoice"
          WHERE "tenantId" = ${tenantId}
            AND "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED', 'DRAFT')
            AND "balanceAmount" > 0
        ), 0) AS outstanding_count
    `,
    prisma.$queryRaw<TeamPerfRow[]>`
      SELECT
        "ownerId" AS user_id,
        COUNT(*)::int AS total_deals,
        COUNT(*) FILTER (WHERE "stage" = 'WON'::"DealStage" ${dealClosedDateConditions})::int AS deals_closed,
        COUNT(*) FILTER (WHERE "stage" = 'LOST'::"DealStage" ${dealClosedDateConditions})::int AS lost_deals,
        COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage" ${dealClosedDateConditions}), 0)::double precision AS revenue_value,
        ${prevDealRevenueExpr} AS prev_revenue_value
      FROM "Deal"
      WHERE "tenantId" = ${tenantId}
        AND "deletedAt" IS NULL
        ${dealOwnerConditions}
      GROUP BY "ownerId"
    `,
    prisma.$queryRaw<ActivityAndTargetRow[]>`
      WITH task_counts AS (
        SELECT
          COUNT(*) FILTER (WHERE "status" = 'COMPLETED'::"TaskStatus")::int AS completed_tasks,
          COUNT(*) FILTER (WHERE "status" IN ('PENDING'::"TaskStatus", 'IN_PROGRESS'::"TaskStatus"))::int AS pending_tasks
        FROM "Task"
        WHERE "tenantId" = ${tenantId}
          AND "deletedAt" IS NULL
          ${taskConditions}
      )
      SELECT
        task_counts.completed_tasks,
        task_counts.pending_tasks,
        (
          SELECT COUNT(*)::int
          FROM "Meeting"
          WHERE "tenantId" = ${tenantId}
            ${meetingConditions}
        ) AS meetings_count
      FROM task_counts
    `,
    prisma.$queryRaw<
      Array<{
        value: Prisma.Decimal;
        startDate: Date;
        endDate: Date;
        periodType: string | null;
        actual_revenue: number;
      }>
    >`
      WITH active_target AS (
        SELECT "value", "startDate", "endDate", "periodType"
        FROM "RevenueTarget"
        WHERE "tenantId" = ${tenantId} AND "isActive" = true
        ORDER BY "createdAt" DESC
        LIMIT 1
      )
      SELECT
        t."value",
        t."startDate",
        t."endDate",
        t."periodType",
        COALESCE((
          SELECT SUM(p."amount")::double precision
          FROM "Payment" p
          WHERE p."tenantId" = ${tenantId}
            AND p."status" = 'SUCCESS'
            AND p."reversedAt" IS NULL
            AND p."paymentDate" >= t."startDate"
            AND p."paymentDate" <= t."endDate"
        ), 0) AS actual_revenue
      FROM active_target t
    `,
    prisma.customer.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: { revenue: "desc" },
      take: 5,
      select: { id: true, name: true, company: true, revenue: true },
    }),
    prisma.timelineEvent.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        action: true,
        description: true,
        createdAt: true,
        user: { select: { name: true } },
        lead: { select: { name: true } },
      },
    }),
    prisma.task.findMany({
      where: {
        ...taskWhere,
        status: { notIn: ["COMPLETED", "CANCELLED"] },
        dueDate: { gt: new Date() },
      },
      orderBy: { dueDate: "asc" },
      take: 5,
      select: { id: true, title: true, dueDate: true, status: true },
    }),
    prisma.meeting.findMany({
      where: {
        ...meetingWhere,
        status: { notIn: ["COMPLETED", "CANCELLED"] },
        startTime: { gt: new Date() },
      },
      orderBy: { startTime: "asc" },
      take: 5,
      select: { id: true, title: true, startTime: true, status: true },
    }),
    prisma.tenantUser.findMany({
      where: { tenantId },
      select: {
        isOrgOwner: true,
        role: { select: { name: true } },
        user: {
          select: {
            id: true,
            name: true,
            avatar: true,
            isSuperAdmin: true,
          },
        },
      },
    }),
  ]);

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
    {
      stage: "CONTACTED",
      count: Number(leadSummary?.contacted_count || 0),
      percentage: 0,
    },
    {
      stage: "PROPOSAL_SENT",
      count: Number(leadSummary?.proposal_sent_count || 0),
      percentage: 0,
    },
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

  const topCustomers = topCustomersData.map((c) => ({
    id: c.id,
    name: decryptField(c.name) || c.name,
    company: decryptField(c.company) || c.company,
    revenue: toNumber(c.revenue),
  }));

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

  const insights: Array<{ id: string; type: string; title: string; description: string }> =
    [];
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
      {
        title: "Total Leads",
        value: totalLeadsCount.toString(),
        change: `${openLeadsCount} open`,
        positive: true,
      },
      {
        title: "Open Leads",
        value: openLeadsCount.toString(),
        change: `${totalLeadsCount > 0 ? Math.round((openLeadsCount / totalLeadsCount) * 100) : 0}% of total`,
        positive: true,
      },
      {
        title: "Lead Conversion %",
        value: `${leadConversionRate.toFixed(1)}%`,
        change: `${convertedLeadsCount} of ${totalLeadsCount} leads`,
        positive: leadConversionRate > 0,
      },
      {
        title: "Won Deals",
        value: wonDealsCount.toString(),
        change: `${wonDealsCount} closed won`,
        positive: wonDealsCount > 0,
      },
      {
        title: "Lost Deals",
        value: lostDealsCount.toString(),
        change: `${lostDealsCount} closed lost`,
        positive: lostDealsCount === 0,
      },
      {
        title: "Conversion %",
        value: `${winRate.toFixed(1)}%`,
        change: `${wonDealsCount} of ${wonDealsCount + lostDealsCount} closed deals`,
        positive: winRate > 0,
      },
      {
        title: "Revenue",
        value: wonDealValue,
        change: `${wonDealsCount} deals won`,
        positive: wonDealValue > 0,
      },
      {
        title: "Collected Revenue",
        value: collectedRevenue,
        change: "settled payments",
        positive: collectedRevenue > 0,
      },
      {
        title: "Outstanding Balance",
        value: outstandingBalance,
        change: `${outstandingCount} open invoices`,
        positive: outstandingBalance === 0,
      },
      {
        title: "Avg Deal Size",
        value: averageDealSize,
        change: "per won deal",
        positive: averageDealSize > 0,
      },
      {
        title: "Pipeline Value",
        value: pipelineValue,
        change: `${openDealsCount} open deals`,
        positive: pipelineValue > 0,
      },
      {
        title: "Forecast Revenue",
        value: weightedForecast,
        change: "weighted pipeline",
        positive: weightedForecast > 0,
      },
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
