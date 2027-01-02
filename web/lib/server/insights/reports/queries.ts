import { Prisma } from "@prisma/client";
import prisma from "@/lib/server/prisma";
import {
  type ActivityAndTargetRow,
  type DealSummaryRow,
  type FinanceSummaryRow,
  joinConditions,
  type LeadSummaryRow,
  type TeamPerfRow,
  type TopCustomerRow,
} from "./types";

export async function fetchReportQueries({
  tenantId,
  start,
  endExclusive,
  prevStart,
  prevEndExclusive,
  assignedToId,
  teamId,
  todayStart,
}: {
  tenantId: string;
  start: Date | null;
  endExclusive: Date | null;
  prevStart: Date | null;
  prevEndExclusive: Date | null;
  assignedToId: string | null;
  teamId: string | null;
  todayStart: Date;
}) {
  const upcomingTaskWhere: Prisma.TaskWhereInput = { tenantId, deletedAt: null };
  if (assignedToId) upcomingTaskWhere.assignedToId = assignedToId;
  if (teamId) upcomingTaskWhere.teamId = teamId;

  const upcomingMeetingWhere: Prisma.MeetingWhereInput = { tenantId };
  if (assignedToId) upcomingMeetingWhere.assignedToId = assignedToId;
  if (teamId) upcomingMeetingWhere.teamId = teamId;

  const timelineWhere: Prisma.TimelineEventWhereInput = { tenantId };
  if (start || endExclusive) {
    timelineWhere.createdAt = {};
    if (start) timelineWhere.createdAt.gte = start;
    if (endExclusive) timelineWhere.createdAt.lt = endExclusive;
  }
  if (assignedToId) timelineWhere.userId = assignedToId;

  const leadFilterConditions = joinConditions([
    ...(start ? [Prisma.sql`AND "createdAt" >= ${start}`] : []),
    ...(endExclusive ? [Prisma.sql`AND "createdAt" < ${endExclusive}`] : []),
    ...(assignedToId ? [Prisma.sql`AND "assignedToId" = ${assignedToId}`] : []),
    ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
  ]);

  const dealCreatedConditions = joinConditions([
    ...(start ? [Prisma.sql`AND "createdAt" >= ${start}`] : []),
    ...(endExclusive ? [Prisma.sql`AND "createdAt" < ${endExclusive}`] : []),
    ...(assignedToId ? [Prisma.sql`AND "ownerId" = ${assignedToId}`] : []),
    ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
  ]);

  const dealOwnerConditions = joinConditions([
    ...(assignedToId ? [Prisma.sql`AND "ownerId" = ${assignedToId}`] : []),
    ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
  ]);

  const dealClosedDateConditions = joinConditions([
    ...(start ? [Prisma.sql`AND "updatedAt" >= ${start}`] : []),
    ...(endExclusive ? [Prisma.sql`AND "updatedAt" < ${endExclusive}`] : []),
  ]);

  const prevDealRevenueExpr =
    prevStart && prevEndExclusive
      ? Prisma.sql`COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${prevStart} AND "updatedAt" < ${prevEndExclusive}), 0)::double precision`
      : Prisma.sql`NULL::double precision`;

  const dealTotalPeriodConditions = joinConditions([
    ...(start ? [Prisma.sql`AND "createdAt" >= ${start}`] : []),
    ...(endExclusive ? [Prisma.sql`AND "createdAt" < ${endExclusive}`] : []),
  ]);

  const paymentDateConditions = joinConditions([
    ...(start ? [Prisma.sql`AND "paymentDate" >= ${start}`] : []),
    ...(endExclusive ? [Prisma.sql`AND "paymentDate" < ${endExclusive}`] : []),
  ]);

  const customerPaymentDateConditions = joinConditions([
    ...(start ? [Prisma.sql`AND p."paymentDate" >= ${start}`] : []),
    ...(endExclusive ? [Prisma.sql`AND p."paymentDate" < ${endExclusive}`] : []),
  ]);

  const taskConditions = joinConditions([
    ...(start ? [Prisma.sql`AND "createdAt" >= ${start}`] : []),
    ...(endExclusive ? [Prisma.sql`AND "createdAt" < ${endExclusive}`] : []),
    ...(assignedToId ? [Prisma.sql`AND "assignedToId" = ${assignedToId}`] : []),
    ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
  ]);

  const meetingConditions = joinConditions([
    Prisma.sql`AND "status" <> 'CANCELLED'`,
    ...(start ? [Prisma.sql`AND "startTime" >= ${start}`] : []),
    ...(endExclusive ? [Prisma.sql`AND "startTime" < ${endExclusive}`] : []),
    ...(assignedToId ? [Prisma.sql`AND "assignedToId" = ${assignedToId}`] : []),
    ...(teamId ? [Prisma.sql`AND "teamId" = ${teamId}`] : []),
  ]);

  return Promise.all([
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
      ),
      open_invoices AS (
        SELECT
          COALESCE(SUM("balanceAmount"), 0)::double precision AS outstanding_balance,
          COALESCE(SUM("balanceAmount") FILTER (WHERE "dueDate" IS NOT NULL AND "dueDate" < ${todayStart}), 0)::double precision AS overdue_balance,
          COUNT(*)::int AS outstanding_count
        FROM "Invoice"
        WHERE "tenantId" = ${tenantId}
          AND "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED', 'DRAFT')
          AND "balanceAmount" > 0
      )
      SELECT
        COALESCE((SELECT SUM("amount")::double precision FROM filtered_payments), 0) AS collected_revenue,
        (SELECT jsonb_agg(jsonb_build_object('month', mp.month, 'total', mp.total)) FROM monthly_payments mp) AS monthly_collected,
        open_invoices.outstanding_balance,
        open_invoices.overdue_balance,
        open_invoices.outstanding_count
      FROM open_invoices
    `,
    prisma.$queryRaw<TeamPerfRow[]>`
      SELECT
        "ownerId" AS user_id,
        COUNT(*) FILTER (WHERE true ${dealTotalPeriodConditions})::int AS total_deals,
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
            AND p."paymentDate" < ((t."endDate" AT TIME ZONE 'UTC')::date + INTERVAL '1 day') AT TIME ZONE 'UTC'
        ), 0) AS actual_revenue
      FROM active_target t
    `,
    prisma.$queryRaw<TopCustomerRow[]>`
      SELECT
        c."id",
        c."name",
        c."company",
        COALESCE(SUM(p."amount"), 0)::double precision AS revenue
      FROM "Payment" p
      LEFT JOIN "Invoice" i ON i."id" = p."invoiceId" AND i."tenantId" = p."tenantId"
      LEFT JOIN "Project" pr ON pr."id" = p."projectId" AND pr."tenantId" = p."tenantId"
      JOIN "Customer" c ON c."id" = COALESCE(i."customerId", pr."customerId") AND c."tenantId" = p."tenantId"
      WHERE p."tenantId" = ${tenantId}
        AND p."status" = 'SUCCESS'
        AND p."reversedAt" IS NULL
        AND c."deletedAt" IS NULL
        ${customerPaymentDateConditions}
      GROUP BY c."id", c."name", c."company"
      HAVING COALESCE(SUM(p."amount"), 0) > 0
      ORDER BY revenue DESC
      LIMIT 100
    `,
    prisma.timelineEvent.findMany({
      where: timelineWhere,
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
        ...upcomingTaskWhere,
        status: { notIn: ["COMPLETED", "CANCELLED"] },
        dueDate: { gt: new Date() },
      },
      orderBy: { dueDate: "asc" },
      take: 5,
      select: { id: true, title: true, dueDate: true, status: true },
    }),
    prisma.meeting.findMany({
      where: {
        ...upcomingMeetingWhere,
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
}
