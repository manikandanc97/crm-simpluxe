import type { Prisma } from "@prisma/client";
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

export async function getReportsData(tenantId: string, filters: ReportFilters = {}) {
  const currency = await getTenantCurrency(tenantId);

  const baseWhere: Prisma.LeadWhereInput = { tenantId, deletedAt: null };
  if (filters.startDate || filters.endDate) {
    baseWhere.createdAt = {};
    if (filters.startDate) baseWhere.createdAt.gte = new Date(filters.startDate);
    if (filters.endDate) baseWhere.createdAt.lte = new Date(filters.endDate);
  }
  if (filters.assignedToId) baseWhere.assignedToId = filters.assignedToId;

  const taskWhere: Prisma.TaskWhereInput = { tenantId, deletedAt: null };
  if (filters.startDate || filters.endDate) {
    taskWhere.createdAt = {};
    if (filters.startDate) taskWhere.createdAt.gte = new Date(filters.startDate);
    if (filters.endDate) taskWhere.createdAt.lte = new Date(filters.endDate);
  }
  if (filters.assignedToId) taskWhere.assignedToId = filters.assignedToId;

  const meetingWhere: Prisma.MeetingWhereInput = { tenantId };
  if (filters.startDate || filters.endDate) {
    meetingWhere.createdAt = {};
    if (filters.startDate) meetingWhere.createdAt.gte = new Date(filters.startDate);
    if (filters.endDate) meetingWhere.createdAt.lte = new Date(filters.endDate);
  }
  if (filters.assignedToId) meetingWhere.assignedToId = filters.assignedToId;

  const dealWhere: Prisma.DealWhereInput = { tenantId, deletedAt: null };
  if (filters.startDate || filters.endDate) {
    dealWhere.createdAt = {};
    if (filters.startDate) dealWhere.createdAt.gte = new Date(filters.startDate);
    if (filters.endDate) dealWhere.createdAt.lte = new Date(filters.endDate);
  }
  if (filters.assignedToId) dealWhere.ownerId = filters.assignedToId;

  const [
    totalLeadsCount,
    wonDealsCount,
    lostDealsCount,
    allWonLeads,
    openLeadsAgg,
    funnelCounts,
    leadSourcesData,
    teamLeadsData,
    teamDealsData,
    topCustomersData,
    recentActivitiesData,
    upcomingTasksData,
    upcomingMeetingsData,
    revenueTargetData,
    salesActivitiesTasks,
    salesActivitiesMeetings,
    allUsers,
  ] = await Promise.all([
    prisma.lead.count({ where: baseWhere }),
    prisma.lead.count({ where: { ...baseWhere, stage: "WON" } }),
    prisma.lead.count({ where: { ...baseWhere, stage: "LOST" } }),
    prisma.lead.findMany({
      where: { ...baseWhere, stage: "WON" },
      select: {
        value: true,
        updatedAt: true,
      },
    }),
    prisma.lead.aggregate({
      where: { ...baseWhere, stage: { notIn: ["WON", "LOST"] } },
      _sum: { value: true },
    }),
    prisma.lead.groupBy({
      by: ["stage"],
      where: baseWhere,
      _count: { id: true },
    }),
    prisma.lead.groupBy({
      by: ["source"],
      where: baseWhere,
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    }),
    prisma.lead.findMany({
      where: { ...baseWhere, assignedToId: { not: null } },
      select: { id: true, assignedToId: true, stage: true, value: true },
    }),
    prisma.deal.findMany({
      where: { ...dealWhere, ownerId: { not: null } },
      select: { ownerId: true, stage: true, value: true, leadId: true },
    }),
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
    prisma.revenueTarget.findFirst({
      where: { tenantId, isActive: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.task.groupBy({
      by: ["status"],
      where: taskWhere,
      _count: { id: true },
    }),
    prisma.meeting.count({ where: meetingWhere }),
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

  const openDealsCount = totalLeadsCount - wonDealsCount - lostDealsCount;
  const totalRevenue = allWonLeads.reduce((sum, lead) => sum + toNumber(lead.value), 0);
  const averageDealSize = wonDealsCount > 0 ? totalRevenue / wonDealsCount : 0;
  const forecastRevenue = toNumber(openLeadsAgg._sum.value);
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
  for (const lead of allWonLeads) {
    const date = new Date(lead.updatedAt);
    revenueChart[date.getMonth()].total += toNumber(lead.value);
  }

  const funnelMap = new Map(funnelCounts.map((f) => [f.stage, f._count.id]));
  const funnel = [
    { stage: "NEW", count: funnelMap.get("NEW") || 0, percentage: 0 },
    { stage: "CONTACTED", count: funnelMap.get("CONTACTED") || 0, percentage: 0 },
    { stage: "PROPOSAL_SENT", count: funnelMap.get("PROPOSAL_SENT") || 0, percentage: 0 },
    { stage: "WON", count: funnelMap.get("WON") || 0, percentage: 0 },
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

  const leadSources = leadSourcesData.map((ls) => ({
    name: ls.source || "Unknown",
    value: ls._count.id,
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

  const countedLeadIds = new Set<string>();

  for (const deal of teamDealsData) {
    const userId = deal.ownerId;
    if (!userId) continue;
    if (deal.leadId) countedLeadIds.add(deal.leadId);
    if (!teamMap.has(userId)) {
      const user = allUsers.find((u) => u.id === userId);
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
    member.totalDeals += 1;
    if (deal.stage === "WON") {
      member.dealsClosed += 1;
      member.revenueValue += toNumber(deal.value);
    }
  }

  for (const lead of teamLeadsData) {
    const userId = lead.assignedToId;
    if (!userId || countedLeadIds.has(lead.id)) continue;
    if (!teamMap.has(userId)) {
      const user = allUsers.find((u) => u.id === userId);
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
    member.totalDeals += 1;
    if (lead.stage === "WON") {
      member.dealsClosed += 1;
      member.revenueValue += toNumber(lead.value);
    }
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

  const targetValue = revenueTargetData ? toNumber(revenueTargetData.value) : 0;
  const targetChange = targetValue > 0 ? (totalRevenue / targetValue) * 100 : 0;
  const revenueTarget = {
    revenue: totalRevenue,
    target: targetValue,
    change: formatPercentage(targetChange / 100),
    positive: targetChange >= 100,
  };

  const completedTasks =
    salesActivitiesTasks.find((t) => t.status === "COMPLETED")?._count.id || 0;
  const pendingTasks = salesActivitiesTasks
    .filter((t) => t.status === "PENDING" || t.status === "IN_PROGRESS")
    .reduce((sum, t) => sum + t._count.id, 0);
  const salesActivities = [
    { name: "Completed Tasks", value: completedTasks },
    { name: "Pending Tasks", value: pendingTasks },
    { name: "Meetings", value: salesActivitiesMeetings },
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
