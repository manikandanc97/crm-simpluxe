import { formatRelativeDate } from "@/lib/server/crm/formatters";
import { startOfUtcDay } from "@/lib/server/insights/metrics";
import prisma from "@/lib/server/prisma";

export async function getEmployeeDashboardData(tenantId: string, userId: string) {
  const now = new Date();
  const todayStart = startOfUtcDay(now);
  const todayEnd = new Date(todayStart);
  todayEnd.setUTCDate(todayEnd.getUTCDate() + 1);

  const sevenDaysAgo = new Date(todayStart);
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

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

  const counts = countsRaw?.[0];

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
    myTasks: Number(counts?.my_pending_tasks || 0),
    myTodayMeetings: Number(counts?.my_today_meetings || 0),
    myUpcomingMeetings: Number(counts?.my_upcoming_meetings || 0),
    myLeads: Number(counts?.my_assigned_leads || 0),
    myDeals: Number(counts?.my_assigned_deals || 0),
    myActivities: recentTasks.length + recentLeads.length,
    recentActivities,
  };
}
