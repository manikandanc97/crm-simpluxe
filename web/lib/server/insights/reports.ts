import { Prisma } from "@prisma/client";
import {
  formatCurrency,
  formatPercentage,
  getTenantCurrency,
  toNumber,
} from "@/lib/server/crm/formatters";
import { decryptField } from "@/lib/server/encryption";
import prisma from "@/lib/server/prisma";

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  assignedToId?: string;
  teamId?: string;
  pipeline?: string;
}

interface LeadSummaryRow {
  total_leads: number;
  won_deals: number;
  lost_deals: number;
  total_revenue: number;
  forecast_revenue: number;
  new_count: number;
  contacted_count: number;
  proposal_sent_count: number;
  monthly_revenue: Array<{ month: number; total: number }> | null;
  lead_sources: Array<{ name: string; value: number }> | null;
}

interface TeamPerfRow {
  user_id: string;
  total_deals: number;
  deals_closed: number;
  revenue_value: number;
}

interface ActivityAndTargetRow {
  completed_tasks: number;
  pending_tasks: number;
  meetings_count: number;
  target_value: number;
}

export async function getReportsData(
  tenantId: string,
  filters: ReportFilters = {},
  currencyOverride?: string
) {
  const currency = currencyOverride || (await getTenantCurrency(tenantId));

  const startDate = filters.startDate ? new Date(filters.startDate) : null;
  const endDate = filters.endDate ? new Date(filters.endDate) : null;
  const assignedToId = filters.assignedToId || null;

  const taskWhere: Prisma.TaskWhereInput = { tenantId, deletedAt: null };
  if (startDate || endDate) {
    taskWhere.createdAt = {};
    if (startDate) taskWhere.createdAt.gte = startDate;
    if (endDate) taskWhere.createdAt.lte = endDate;
  }
  if (assignedToId) taskWhere.assignedToId = assignedToId;

  const meetingWhere: Prisma.MeetingWhereInput = { tenantId };
  if (startDate || endDate) {
    meetingWhere.createdAt = {};
    if (startDate) meetingWhere.createdAt.gte = startDate;
    if (endDate) meetingWhere.createdAt.lte = endDate;
  }
  if (assignedToId) meetingWhere.assignedToId = assignedToId;

  const leadDateConditions = Prisma.join(
    [
      ...(startDate ? [Prisma.sql`AND "createdAt" >= ${startDate}`] : []),
      ...(endDate ? [Prisma.sql`AND "createdAt" <= ${endDate}`] : []),
    ],
    " "
  );
  const leadAssigneeCondition = assignedToId
    ? Prisma.sql`AND "assignedToId" = ${assignedToId}`
    : Prisma.empty;
  const qualifiedLeadConditions = Prisma.join(
    [
      ...(startDate ? [Prisma.sql`AND l."createdAt" >= ${startDate}`] : []),
      ...(endDate ? [Prisma.sql`AND l."createdAt" <= ${endDate}`] : []),
      ...(assignedToId ? [Prisma.sql`AND l."assignedToId" = ${assignedToId}`] : []),
    ],
    " "
  );
  const dealConditions = Prisma.join(
    [
      ...(startDate ? [Prisma.sql`AND "createdAt" >= ${startDate}`] : []),
      ...(endDate ? [Prisma.sql`AND "createdAt" <= ${endDate}`] : []),
      ...(assignedToId ? [Prisma.sql`AND "ownerId" = ${assignedToId}`] : []),
    ],
    " "
  );
  const taskConditions = Prisma.join(
    [
      ...(startDate ? [Prisma.sql`AND "createdAt" >= ${startDate}`] : []),
      ...(endDate ? [Prisma.sql`AND "createdAt" <= ${endDate}`] : []),
      ...(assignedToId ? [Prisma.sql`AND "assignedToId" = ${assignedToId}`] : []),
    ],
    " "
  );
  const meetingConditions = Prisma.join(
    [
      ...(startDate ? [Prisma.sql`AND "createdAt" >= ${startDate}`] : []),
      ...(endDate ? [Prisma.sql`AND "createdAt" <= ${endDate}`] : []),
      ...(assignedToId ? [Prisma.sql`AND "assignedToId" = ${assignedToId}`] : []),
    ],
    " "
  );

  // Consolidated from 17 concurrent queries down to 8 (safe under connection_limit=10).
  const [
    leadAggRows,
    teamPerfRows,
    activityAndTargetRows,
    topCustomersData,
    recentActivitiesData,
    upcomingTasksData,
    upcomingMeetingsData,
    allUsers,
  ] = await Promise.all([
    prisma.$queryRaw<LeadSummaryRow[]>`
      WITH filtered_leads AS (
        SELECT "stage", "value", "source", "updatedAt"
        FROM "Lead"
        WHERE "tenantId" = ${tenantId}
          AND "deletedAt" IS NULL
          ${leadDateConditions}
          ${leadAssigneeCondition}
      ),
      summary AS (
        SELECT
          COUNT(*)::int AS total_leads,
          COUNT(*) FILTER (WHERE "stage" = 'WON')::int AS won_deals,
          COUNT(*) FILTER (WHERE "stage" = 'LOST')::int AS lost_deals,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'), 0)::double precision AS total_revenue,
          COALESCE(SUM("value") FILTER (WHERE "stage" NOT IN ('WON', 'LOST')), 0)::double precision AS forecast_revenue,
          COUNT(*) FILTER (WHERE "stage" = 'NEW')::int AS new_count,
          COUNT(*) FILTER (WHERE "stage" = 'CONTACTED')::int AS contacted_count,
          COUNT(*) FILTER (WHERE "stage" = 'PROPOSAL_SENT')::int AS proposal_sent_count
        FROM filtered_leads
      ),
      monthly AS (
        SELECT
          EXTRACT(MONTH FROM "updatedAt")::int AS month,
          COALESCE(SUM("value"), 0)::double precision AS total
        FROM filtered_leads
        WHERE "stage" = 'WON'
        GROUP BY EXTRACT(MONTH FROM "updatedAt")::int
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
        (SELECT jsonb_agg(jsonb_build_object('month', m.month, 'total', m.total)) FROM monthly m) AS monthly_revenue,
        (SELECT jsonb_agg(jsonb_build_object('name', s.name, 'value', s.value) ORDER BY s.value DESC) FROM sources s) AS lead_sources
      FROM summary
    `,
    prisma.$queryRaw<TeamPerfRow[]>`
      WITH filtered_deals AS (
        SELECT "ownerId", "stage", "value", "leadId"
        FROM "Deal"
        WHERE "tenantId" = ${tenantId}
          AND "deletedAt" IS NULL
          AND "ownerId" IS NOT NULL
          ${dealConditions}
      ),
      counted_leads AS (
        SELECT DISTINCT "leadId"
        FROM filtered_deals
        WHERE "leadId" IS NOT NULL
      ),
      combined AS (
        SELECT
          "ownerId" AS user_id,
          COUNT(*)::int AS total_deals,
          COUNT(*) FILTER (WHERE "stage" = 'WON')::int AS deals_closed,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'), 0)::double precision AS revenue_value
        FROM filtered_deals
        GROUP BY "ownerId"
        UNION ALL
        SELECT
          l."assignedToId" AS user_id,
          COUNT(*)::int AS total_deals,
          COUNT(*) FILTER (WHERE l."stage" = 'WON')::int AS deals_closed,
          COALESCE(SUM(l."value") FILTER (WHERE l."stage" = 'WON'), 0)::double precision AS revenue_value
        FROM "Lead" l
        WHERE l."tenantId" = ${tenantId}
          AND l."deletedAt" IS NULL
          AND l."assignedToId" IS NOT NULL
          ${qualifiedLeadConditions}
          AND NOT EXISTS (
            SELECT 1 FROM counted_leads cl WHERE cl."leadId" = l."id"
          )
        GROUP BY l."assignedToId"
      )
      SELECT
        user_id,
        SUM(total_deals)::int AS total_deals,
        SUM(deals_closed)::int AS deals_closed,
        COALESCE(SUM(revenue_value), 0)::double precision AS revenue_value
      FROM combined
      GROUP BY user_id
    `,
    prisma.$queryRaw<ActivityAndTargetRow[]>`
      WITH task_counts AS (
        SELECT
          COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS completed_tasks,
          COUNT(*) FILTER (WHERE "status" IN ('PENDING', 'IN_PROGRESS'))::int AS pending_tasks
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
        ) AS meetings_count,
        COALESCE(
          (
            SELECT "value"::double precision
            FROM "RevenueTarget"
            WHERE "tenantId" = ${tenantId}
              AND "isActive" = true
            ORDER BY "createdAt" DESC
            LIMIT 1
          ),
          0
        ) AS target_value
      FROM task_counts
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
    prisma.user.findMany({
      where: { memberships: { some: { tenantId } } },
      select: {
        id: true,
        name: true,
        isSuperAdmin: true,
        memberships: {
          where: { tenantId },
          take: 1,
          select: {
            isOrgOwner: true,
            role: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const leadSummary = leadAggRows[0];
  const activityAndTarget = activityAndTargetRows[0];

  const totalLeadsCount = Number(leadSummary?.total_leads || 0);
  const wonDealsCount = Number(leadSummary?.won_deals || 0);
  const lostDealsCount = Number(leadSummary?.lost_deals || 0);
  const openDealsCount = totalLeadsCount - wonDealsCount - lostDealsCount;
  const totalRevenue = Number(leadSummary?.total_revenue || 0);
  const averageDealSize = wonDealsCount > 0 ? totalRevenue / wonDealsCount : 0;
  const forecastRevenue = Number(leadSummary?.forecast_revenue || 0);
  const conversionRate =
    wonDealsCount + lostDealsCount > 0
      ? (wonDealsCount / (wonDealsCount + lostDealsCount)) * 100
      : 0;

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
  const revenueChart = months.map((month) => ({ name: month, total: 0 }));
  for (const row of leadSummary?.monthly_revenue || []) {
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
    { stage: "WON", count: wonDealsCount, percentage: 0 },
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
      role: string;
      dealsClosed: number;
      revenueValue: number;
      totalDeals: number;
    }
  >();

  for (const user of allUsers) {
    teamMap.set(user.id, {
      id: user.id,
      name: user.name || "Unknown",
      role: formatRoleLabel(user),
      dealsClosed: 0,
      revenueValue: 0,
      totalDeals: 0,
    });
  }

  for (const row of teamPerfRows) {
    const userId = row.user_id;
    if (!userId) continue;
    if (!teamMap.has(userId)) {
      const user = userById.get(userId);
      teamMap.set(userId, {
        id: userId,
        name: user?.name || "Unknown",
        role: user ? formatRoleLabel(user) : "Team Member",
        dealsClosed: 0,
        revenueValue: 0,
        totalDeals: 0,
      });
    }
    const member = teamMap.get(userId)!;
    member.totalDeals = Number(row.total_deals || 0);
    member.dealsClosed = Number(row.deals_closed || 0);
    member.revenueValue = Number(row.revenue_value || 0);
  }

  const performance = Array.from(teamMap.values())
    .map((member) => ({
      id: member.id,
      name: member.name,
      role: member.role,
      dealsClosed: member.dealsClosed,
      revenueValue: member.revenueValue,
      revenue: formatCurrency(member.revenueValue, currency),
      conversionRate:
        member.totalDeals > 0
          ? formatPercentage(member.dealsClosed / member.totalDeals)
          : "0%",
      trend: "0%",
      trendPositive: true,
    }))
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

  const targetValue = Number(activityAndTarget?.target_value || 0);
  const targetChange = targetValue > 0 ? (totalRevenue / targetValue) * 100 : 0;
  const revenueTarget = {
    revenue: totalRevenue,
    target: targetValue,
    change: formatPercentage(targetChange / 100),
    positive: targetChange >= 100,
  };

  const completedTasks = Number(activityAndTarget?.completed_tasks || 0);
  const pendingTasks = Number(activityAndTarget?.pending_tasks || 0);
  const salesActivities = [
    { name: "Completed Tasks", value: completedTasks },
    { name: "Pending Tasks", value: pendingTasks },
    { name: "Meetings", value: Number(activityAndTarget?.meetings_count || 0) },
  ];

  const insights: Array<{ id: string; type: string; title: string; description: string }> =
    [];
  if (conversionRate > 20 && wonDealsCount > 0) {
    insights.push({
      id: "ins-1",
      type: "leads",
      title: "High Conversion",
      description: `Your team is converting at ${conversionRate.toFixed(1)}%, which is excellent.`,
    });
  } else if (conversionRate < 10 && wonDealsCount + lostDealsCount > 0) {
    insights.push({
      id: "ins-1",
      type: "leads",
      title: "Low Conversion",
      description: `Your conversion rate is ${conversionRate.toFixed(1)}%. Consider reviewing lost deals.`,
    });
  }

  if (topCustomers.length > 0 && topCustomers[0].revenue > 0) {
    insights.push({
      id: "ins-2",
      type: "revenue",
      title: "Top Performer",
      description: `${topCustomers[0].name} is your top customer generating ${formatCurrency(topCustomers[0].revenue, currency)}.`,
    });
  }

  if (performance.length > 0 && performance[0].dealsClosed > 0) {
    insights.push({
      id: "ins-3",
      type: "team",
      title: "Top Sales Rep",
      description: `${performance[0].name} leads the team with ${performance[0].dealsClosed} deals.`,
    });
  }

  return {
    stats: [
      {
        title: "Total Leads",
        value: totalLeadsCount.toString(),
        change: `${openDealsCount} open`,
        positive: true,
      },
      {
        title: "Open Leads",
        value: openDealsCount.toString(),
        change: `${totalLeadsCount > 0 ? ((openDealsCount / totalLeadsCount) * 100).toFixed(0) : 0}% of total`,
        positive: true,
      },
      {
        title: "Won Deals",
        value: wonDealsCount.toString(),
        change: `${wonDealsCount > 0 ? "+" : ""}${wonDealsCount} closed`,
        positive: wonDealsCount > 0,
      },
      {
        title: "Lost Deals",
        value: lostDealsCount.toString(),
        change: `${lostDealsCount} lost`,
        positive: lostDealsCount === 0,
      },
      {
        title: "Conversion %",
        value: `${conversionRate.toFixed(1)}%`,
        change: `${wonDealsCount} of ${totalLeadsCount}`,
        positive: conversionRate > 0,
      },
      {
        title: "Revenue",
        value: totalRevenue,
        change: `${wonDealsCount} deals won`,
        positive: true,
      },
      {
        title: "Avg Deal Size",
        value: averageDealSize,
        change: "per deal",
        positive: true,
      },
      {
        title: "Forecast Revenue",
        value: forecastRevenue,
        change: "weighted pipeline",
        positive: true,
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
