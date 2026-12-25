import type { Prisma } from "@prisma/client";
import type { AuthContext } from "@/lib/server/auth-context";
import { formatRelativeDate } from "@/lib/server/crm/formatters";
import { quotationScope } from "@/lib/server/crm/quotations";
import { decryptField } from "@/lib/server/encryption";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export async function getRecentQuotations(ctx: AuthContext) {
  let where: ReturnType<typeof quotationScope>;
  try {
    where = quotationScope(ctx, "read");
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 403) return [];
    throw error;
  }

  return prisma.quotation.findMany({
    where,
    select: { id: true, quoteNumber: true, client: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
}

export function quotationActivityTitle(quotation: { client: string; quoteNumber: string }) {
  let client: string | undefined;
  try {
    client = decryptField(quotation.client)?.trim();
  } catch (error) {
    // An unreadable client field should not take down the entire dashboard.
    if (!(error instanceof ApiError && error.code === "FIELD_DECRYPTION_FAILED")) throw error;
  }
  return `Quotation: ${client || quotation.quoteNumber}`;
}

export function serializeActivity({ id, title, time }: { id: string; title: string; time: Date }) {
  return { id, title, time: formatRelativeDate(time, { fallback: "Just now" }) };
}

export async function fetchDashboardQueries({
  ctx,
  tenantId,
  currentStart,
  nextStart,
  previousStart,
  previousEnd,
  todayStart,
  bucketStarts,
  bucketEnds,
}: {
  ctx: AuthContext;
  tenantId: string;
  currentStart: Date;
  nextStart: Date;
  previousStart: Date;
  previousEnd: Date;
  todayStart: Date;
  bucketStarts: Date[];
  bucketEnds: Date[];
}) {
  return Promise.all([
    prisma.$queryRaw<
      Array<{
        total_deals: number;
        current_period_deals: number;
        prev_period_deals: number;
        active_deals: number;
        prev_active_deals: number;
        pipeline_value: number;
        weighted_forecast: number;
        won_deals_total: number;
        lost_deals_total: number;
        current_won_deals: number;
        current_lost_deals: number;
        prev_won_deals: number;
        prev_lost_deals: number;
        total_won_value: number;
        current_period_won_value: number;
        prev_period_won_value: number;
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
          COUNT(*) FILTER (WHERE "createdAt" >= ${previousStart} AND "createdAt" < ${previousEnd})::int AS prev_period_deals,
          COUNT(*) FILTER (WHERE "stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage"))::int AS active_deals,
          COUNT(*) FILTER (WHERE "createdAt" < ${currentStart} AND ("stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage") OR "updatedAt" >= ${currentStart}))::int AS prev_active_deals,
          COALESCE(SUM("value") FILTER (WHERE "stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage")), 0)::float AS pipeline_value,
          COALESCE(SUM("value" * LEAST(GREATEST(COALESCE("probability", 0), 0), 100) / 100.0) FILTER (WHERE "stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage")), 0)::float AS weighted_forecast,
          COUNT(*) FILTER (WHERE "stage" = 'WON'::"DealStage")::int AS won_deals_total,
          COUNT(*) FILTER (WHERE "stage" = 'LOST'::"DealStage")::int AS lost_deals_total,
          COUNT(*) FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${currentStart} AND "updatedAt" < ${nextStart})::int AS current_won_deals,
          COUNT(*) FILTER (WHERE "stage" = 'LOST'::"DealStage" AND "updatedAt" >= ${currentStart} AND "updatedAt" < ${nextStart})::int AS current_lost_deals,
          COUNT(*) FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${previousStart} AND "updatedAt" < ${previousEnd})::int AS prev_won_deals,
          COUNT(*) FILTER (WHERE "stage" = 'LOST'::"DealStage" AND "updatedAt" >= ${previousStart} AND "updatedAt" < ${previousEnd})::int AS prev_lost_deals,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage"), 0)::float AS total_won_value,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${currentStart} AND "updatedAt" < ${nextStart}), 0)::float AS current_period_won_value,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${previousStart} AND "updatedAt" < ${previousEnd}), 0)::float AS prev_period_won_value
        FROM "Deal"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      ),
      lead_stats AS (
        SELECT
          COUNT(*)::int AS total_leads,
          COUNT(*) FILTER (WHERE "createdAt" >= ${currentStart} AND "createdAt" < ${nextStart})::int AS current_period_leads,
          COUNT(*) FILTER (WHERE "createdAt" >= ${previousStart} AND "createdAt" < ${previousEnd})::int AS prev_period_leads
        FROM "Lead"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      ),
      customer_stats AS (
        SELECT
          COUNT(*) FILTER (WHERE "createdAt" >= ${currentStart} AND "createdAt" < ${nextStart})::int AS current_period_customers,
          COUNT(*) FILTER (WHERE "createdAt" >= ${previousStart} AND "createdAt" < ${previousEnd})::int AS prev_period_customers
        FROM "Customer"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      ),
      task_stats AS (
        SELECT
          COUNT(*) FILTER (WHERE "status" NOT IN ('COMPLETED'::"TaskStatus", 'CANCELLED'::"TaskStatus"))::int AS pending_tasks_total,
          COUNT(*) FILTER (WHERE "status" NOT IN ('COMPLETED'::"TaskStatus", 'CANCELLED'::"TaskStatus") AND "createdAt" >= ${currentStart} AND "createdAt" < ${nextStart})::int AS current_period_pending_tasks,
          COUNT(*) FILTER (WHERE "status" NOT IN ('COMPLETED'::"TaskStatus", 'CANCELLED'::"TaskStatus") AND "createdAt" >= ${previousStart} AND "createdAt" < ${previousEnd})::int AS prev_period_pending_tasks
        FROM "Task"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      )
      SELECT
        deal_stats.*,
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

    prisma.$queryRaw<
      Array<{
        collected_total: number;
        collected_period: number;
        collected_prev_period: number;
        outstanding_balance: number;
        overdue_balance: number;
        outstanding_count: number;
      }>
    >`
      SELECT
        COALESCE((
          SELECT SUM("amount")::float
          FROM "Payment"
          WHERE "tenantId" = ${tenantId} AND "status" = 'SUCCESS' AND "reversedAt" IS NULL
        ), 0) AS collected_total,
        COALESCE((
          SELECT SUM("amount")::float
          FROM "Payment"
          WHERE "tenantId" = ${tenantId}
            AND "status" = 'SUCCESS'
            AND "reversedAt" IS NULL
            AND "paymentDate" >= ${currentStart}
            AND "paymentDate" < ${nextStart}
        ), 0) AS collected_period,
        COALESCE((
          SELECT SUM("amount")::float
          FROM "Payment"
          WHERE "tenantId" = ${tenantId}
            AND "status" = 'SUCCESS'
            AND "reversedAt" IS NULL
            AND "paymentDate" >= ${previousStart}
            AND "paymentDate" < ${previousEnd}
        ), 0) AS collected_prev_period,
        COALESCE((
          SELECT SUM("balanceAmount")::float
          FROM "Invoice"
          WHERE "tenantId" = ${tenantId}
            AND "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED', 'DRAFT')
            AND "balanceAmount" > 0
        ), 0) AS outstanding_balance,
        COALESCE((
          SELECT SUM("balanceAmount")::float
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

    prisma.$queryRaw<Array<{ idx: number; total: number }>>`
      WITH buckets AS (
        SELECT idx::int AS idx, b_start, b_end
        FROM UNNEST(${bucketStarts}::timestamptz[], ${bucketEnds}::timestamptz[]) WITH ORDINALITY AS t(b_start, b_end, idx)
      )
      SELECT b.idx, COALESCE(SUM(p."amount"), 0)::float AS total
      FROM buckets b
      LEFT JOIN "Payment" p ON p."tenantId" = ${tenantId}
        AND p."status" = 'SUCCESS' AND p."reversedAt" IS NULL
        AND p."paymentDate" >= b.b_start AND p."paymentDate" < b.b_end
      GROUP BY b.idx ORDER BY b.idx
    `,

    prisma.$queryRaw<
      Array<{
        idx: number;
        deals_cum: number;
        active_deals_count: number;
        revenue_cum: number;
        won_cum: number;
        lost_cum: number;
        leads_cum: number;
      }>
    >`
      WITH buckets AS (
        SELECT
          idx::int AS idx,
          b_start,
          b_end
        FROM UNNEST(${bucketStarts}::timestamptz[], ${bucketEnds}::timestamptz[]) WITH ORDINALITY AS t(b_start, b_end, idx)
      ),
      tenant_deals AS (
        SELECT "stage", "value", "createdAt", "updatedAt"
        FROM "Deal"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      ),
      tenant_leads AS (
        SELECT "createdAt"
        FROM "Lead"
        WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      )
      SELECT
        b.idx,
        COALESCE(d.deals_cum, 0)::int AS deals_cum,
        COALESCE(d.active_deals_count, 0)::int AS active_deals_count,
        COALESCE(d.revenue_cum, 0)::float AS revenue_cum,
        COALESCE(d.won_cum, 0)::int AS won_cum,
        COALESCE(d.lost_cum, 0)::int AS lost_cum,
        COALESCE(l.leads_cum, 0)::int AS leads_cum
      FROM buckets b
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*) FILTER (WHERE "createdAt" >= ${currentStart} AND "createdAt" < b.b_end) AS deals_cum,
          COUNT(*) FILTER (WHERE "createdAt" < b.b_end AND ("stage" NOT IN ('WON'::"DealStage", 'LOST'::"DealStage") OR "updatedAt" >= b.b_end)) AS active_deals_count,
          COALESCE(SUM("value") FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${currentStart} AND "updatedAt" < b.b_end), 0) AS revenue_cum,
          COUNT(*) FILTER (WHERE "stage" = 'WON'::"DealStage" AND "updatedAt" >= ${currentStart} AND "updatedAt" < b.b_end) AS won_cum,
          COUNT(*) FILTER (WHERE "stage" = 'LOST'::"DealStage" AND "updatedAt" >= ${currentStart} AND "updatedAt" < b.b_end) AS lost_cum
        FROM tenant_deals
      ) d ON true
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*) FILTER (WHERE "createdAt" >= ${currentStart} AND "createdAt" < b.b_end) AS leads_cum
        FROM tenant_leads
      ) l ON true
      ORDER BY b.idx ASC
    `,

    prisma.deal.findMany({
      where: { tenantId, deletedAt: null },
      select: { id: true, name: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),

    getRecentQuotations(ctx),

    prisma.task.findMany({
      where: { tenantId, deletedAt: null, status: "COMPLETED" },
      select: { id: true, title: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),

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

    prisma.project.groupBy({ by: ["status"], where: { tenantId, deletedAt: null }, _count: { _all: true } }),

    prisma.$queryRaw<Array<{ id: string; project_id: string; project_name: string; name: string; due_date: Date | null; remaining: number }>>`
      WITH schedule_remaining AS (
        SELECT s."id", s."projectId" AS project_id, p."name" AS project_name, s."name", s."dueDate" AS due_date,
          GREATEST(s."amount" - COALESCE((SELECT SUM(a."amount") FROM "ProjectPaymentAllocation" a JOIN "Payment" pay ON pay."id" = a."paymentId" AND pay."tenantId" = a."tenantId" WHERE a."tenantId" = s."tenantId" AND a."scheduleId" = s."id" AND pay."status" = 'SUCCESS' AND pay."reversedAt" IS NULL), 0), 0)::float AS remaining
        FROM "ProjectPaymentSchedule" s JOIN "Project" p ON p."id" = s."projectId" AND p."tenantId" = s."tenantId"
        WHERE s."tenantId" = ${tenantId} AND s."status" <> 'CANCELLED' AND p."deletedAt" IS NULL
      ), ranked AS (
        SELECT schedule_remaining.*, ROW_NUMBER() OVER (PARTITION BY CASE WHEN due_date < ${todayStart} THEN 'overdue' ELSE 'upcoming' END ORDER BY due_date ASC NULLS LAST) AS bucket_row
        FROM schedule_remaining WHERE remaining > 0
      )
      SELECT id, project_id, project_name, name, due_date, remaining FROM ranked WHERE bucket_row <= 5
      ORDER BY due_date ASC NULLS LAST
    `,

    prisma.$queryRaw<Array<{ invoiced: number; outstanding: number; unbilled: number; ambiguous: number; upcoming_collections: number; overdue_collections: number }>>`
      WITH active_invoices AS (
        SELECT "projectId", SUM(COALESCE(NULLIF("totalAmount", 0), "amount")) AS total,
          SUM(COALESCE(NULLIF("taxableAmount", 0), GREATEST(COALESCE(NULLIF("totalAmount", 0), "amount") - "cgstAmount" - "sgstAmount" - "igstAmount" - "otherTaxAmount", 0))) AS taxable
        FROM "Invoice" WHERE "tenantId" = ${tenantId} AND "status" NOT IN ('CANCELLED','VOID','REFUNDED','DRAFT') GROUP BY "projectId"
      ), schedule_allocations AS (
        SELECT a."scheduleId", SUM(a."amount") AS allocated
        FROM "ProjectPaymentAllocation" a JOIN "Payment" pay ON pay."id" = a."paymentId" AND pay."tenantId" = a."tenantId"
        WHERE a."tenantId" = ${tenantId} AND pay."status" = 'SUCCESS' AND pay."reversedAt" IS NULL
        GROUP BY a."scheduleId"
      ), schedule_remaining AS (
        SELECT GREATEST(s."amount" - COALESCE(a.allocated, 0), 0) AS remaining, s."dueDate"
        FROM "ProjectPaymentSchedule" s JOIN "Project" p ON p."id" = s."projectId" AND p."tenantId" = s."tenantId"
        LEFT JOIN schedule_allocations a ON a."scheduleId" = s."id"
        WHERE s."tenantId" = ${tenantId} AND s."status" <> 'CANCELLED' AND p."deletedAt" IS NULL
      )
      SELECT COALESCE((SELECT SUM(COALESCE(NULLIF("totalAmount", 0), "amount")) FROM "Invoice" WHERE "tenantId" = ${tenantId} AND "status" NOT IN ('CANCELLED','VOID','REFUNDED','DRAFT')),0)::float AS invoiced,
        COALESCE((SELECT SUM("balanceAmount") FROM "Invoice" WHERE "tenantId" = ${tenantId} AND "status" NOT IN ('PAID','CANCELLED','VOID','REFUNDED','DRAFT') AND "balanceAmount" > 0),0)::float AS outstanding,
        COALESCE((SELECT SUM(GREATEST(p."contractValue" - CASE WHEN p."taxBasis" = 'INCLUSIVE_OF_TAX'::"ProjectTaxBasis" THEN COALESCE(i.total,0) ELSE COALESCE(i.taxable,0) END, 0)) FROM "Project" p LEFT JOIN active_invoices i ON i."projectId" = p."id" WHERE p."tenantId" = ${tenantId} AND p."deletedAt" IS NULL AND p."taxBasis" <> 'UNSPECIFIED'::"ProjectTaxBasis"),0)::float AS unbilled,
        (SELECT COUNT(*)::int FROM "Project" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL AND "taxBasis" = 'UNSPECIFIED'::"ProjectTaxBasis") AS ambiguous,
        COALESCE((SELECT SUM(remaining) FROM schedule_remaining WHERE "dueDate" >= ${todayStart}),0)::float AS upcoming_collections,
        COALESCE((SELECT SUM(remaining) FROM schedule_remaining WHERE "dueDate" < ${todayStart}),0)::float AS overdue_collections
    `,

    prisma.timelineEvent.findMany({
      where: {
        tenantId,
        projectId: { not: null },
        action: {
          in: [
            "PROJECT_AUTO_CREATED",
            "PROJECT_CREATED",
            "PROJECT_STATUS_CHANGED",
            "PROJECT_CLOSED",
            "PROJECT_REOPENED",
            "PAYMENT_RECORDED",
            "PAYMENT_REVERSED",
            "PAYMENT_ALLOCATION_REMOVED",
            "PAYMENT_ALLOCATED",
            "PAYMENT_SCHEDULE_CREATED",
            "PAYMENT_SCHEDULE_UPDATED",
            "PAYMENT_SCHEDULE_CANCELLED",
          ],
        },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, action: true, description: true, createdAt: true },
    }),
  ]);
}
