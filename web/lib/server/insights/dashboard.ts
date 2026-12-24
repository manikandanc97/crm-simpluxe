import type { Prisma } from "@prisma/client";
import {
  formatCurrency,
  formatPercentage,
  formatRelativeDate,
  toNumber,
} from "@/lib/server/crm/formatters";
import type { AuthContext } from "@/lib/server/auth-context";
import { quotationScope } from "@/lib/server/crm/quotations";
import { decryptField } from "@/lib/server/encryption";
import { ApiError } from "@/lib/server/http";
import {
  calculatePeriodChange,
  calculateTargetAttainment,
  calculateWinRate,
  resolvePeriodBounds,
  startOfUtcDay,
} from "@/lib/server/insights/metrics";
import prisma from "@/lib/server/prisma";

export function buildSparklineBuckets(
  period: string,
  start: Date | null,
  now: Date,
  historyStart?: Date | null
): Array<{ start: Date; end: Date }> {
  const todayStart = startOfUtcDay(now);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setUTCDate(tomorrowStart.getUTCDate() + 1);
  const effectiveNow = now.getTime() > todayStart.getTime() ? now : tomorrowStart;

  const splitEvenly = (from: Date, to: Date, count: number) => {
    const startMs = from.getTime();
    const endMs = Math.max(to.getTime(), startMs + count * 60 * 1000);
    const step = (endMs - startMs) / count;
    const buckets: Array<{ start: Date; end: Date }> = [];
    for (let i = 0; i < count; i++) {
      buckets.push({
        start: new Date(Math.round(startMs + i * step)),
        end: new Date(Math.round(startMs + (i + 1) * step)),
      });
    }
    return buckets;
  };

  if (period === "today") {
    return splitEvenly(todayStart, effectiveNow, 7);
  }

  if (period === "year") {
    const yearStart = start ?? new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const currentMonth = now.getUTCMonth();
    if (currentMonth >= 1) {
      const buckets: Array<{ start: Date; end: Date }> = [];
      for (let m = 0; m <= currentMonth; m++) {
        buckets.push({
          start: new Date(Date.UTC(now.getUTCFullYear(), m, 1)),
          end: new Date(Date.UTC(now.getUTCFullYear(), m + 1, 1)),
        });
      }
      return buckets;
    }
    // January: use daily buckets up to today
    const janDays = now.getUTCDate();
    if (janDays >= 2) {
      const buckets: Array<{ start: Date; end: Date }> = [];
      for (let d = 1; d <= janDays; d++) {
        buckets.push({
          start: new Date(Date.UTC(now.getUTCFullYear(), 0, d)),
          end: new Date(Date.UTC(now.getUTCFullYear(), 0, d + 1)),
        });
      }
      return buckets;
    }
    return splitEvenly(yearStart, effectiveNow, 7);
  }

  if (period === "1m" || period === "6m" || period === "1y") {
    return splitEvenly(start ?? todayStart, now, period === "1m" ? 15 : period === "6m" ? 6 : 12);
  }

  if (period === "all") {
    return splitEvenly(historyStart ?? todayStart, now, 12);
  }

  // week, 7d, month, quarter: daily (or weekly for quarter) from period start up to today
  const periodStart = start ?? new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
  const spanDays = Math.round(
    (tomorrowStart.getTime() - periodStart.getTime()) / (24 * 60 * 60 * 1000)
  );

  if (spanDays < 2) {
    return splitEvenly(periodStart, effectiveNow, 7);
  }

  if (period === "quarter" && spanDays > 14) {
    const buckets: Array<{ start: Date; end: Date }> = [];
    let cursor = new Date(periodStart);
    while (cursor.getTime() < tomorrowStart.getTime()) {
      const next = new Date(cursor);
      next.setUTCDate(next.getUTCDate() + 7);
      buckets.push({
        start: cursor,
        end: next.getTime() > tomorrowStart.getTime() ? tomorrowStart : next,
      });
      cursor = next;
    }
    return buckets.length >= 2 ? buckets : splitEvenly(periodStart, tomorrowStart, 7);
  }

  const buckets: Array<{ start: Date; end: Date }> = [];
  for (let i = 0; i < spanDays; i++) {
    const dStart = new Date(periodStart);
    dStart.setUTCDate(dStart.getUTCDate() + i);
    const dEnd = new Date(dStart);
    dEnd.setUTCDate(dEnd.getUTCDate() + 1);
    buckets.push({ start: dStart, end: dEnd });
  }
  return buckets;
}

async function getRecentQuotations(ctx: AuthContext) {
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

function quotationActivityTitle(quotation: { client: string; quoteNumber: string }) {
  let client: string | undefined;
  try {
    client = decryptField(quotation.client)?.trim();
  } catch (error) {
    // An unreadable client field should not take down the entire dashboard.
    if (!(error instanceof ApiError && error.code === "FIELD_DECRYPTION_FAILED")) throw error;
  }
  return `Quotation: ${client || quotation.quoteNumber}`;
}

function serializeActivity({ id, title, time }: { id: string; title: string; time: Date }) {
  return { id, title, time: formatRelativeDate(time, { fallback: "Just now" }) };
}

export async function getDashboardData(ctx: AuthContext, timeframe = "month") {
  const { tenantId } = ctx;
  const currency = ctx.tenantUser.tenant.currency || "INR";
  const now = new Date();
  const bounds = resolvePeriodBounds(timeframe, now);

  // When timeframe is "all", compare against an unbounded range (no previous period).
  const hasPeriod = bounds.start !== null && bounds.end !== null;
  const currentStart = bounds.start ?? new Date(Date.UTC(1970, 0, 1));
  const nextStart = bounds.end ?? new Date(Date.UTC(2100, 0, 1));
  const previousStart = bounds.prevStart ?? currentStart;
  const previousEnd = bounds.prevEnd ?? currentStart;

  const todayStart = startOfUtcDay(now);
  const historyRows = bounds.period === "all" ? await prisma.$queryRaw<Array<{ first_date: Date | null }>>`
    SELECT LEAST(
      COALESCE((SELECT MIN("createdAt") FROM "Deal" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL), ${now}),
      COALESCE((SELECT MIN("createdAt") FROM "Lead" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL), ${now}),
      COALESCE((SELECT MIN("paymentDate") FROM "Payment" WHERE "tenantId" = ${tenantId} AND "status" = 'SUCCESS' AND "reversedAt" IS NULL), ${now})
    ) AS first_date
  ` : [];
  const sparklineBuckets = buildSparklineBuckets(bounds.period, bounds.start, now, historyRows[0]?.first_date);
  const bucketStarts = sparklineBuckets.map((b) => b.start);
  const bucketEnds = sparklineBuckets.map((b) => b.end);

  const [
    summaryRaw,
    financeRaw,
    monthlySalesRaw,
    sparklinesRaw,
    recentDeals,
    recentQuotations,
    recentCompletedTasks,
    revenueTargetData,
    projectStatusRows,
    collectionRows,
    financialRows,
    projectActivityRows,
  ] = await Promise.all([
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

  const kpi = summaryRaw?.[0];
  const fin = financeRaw?.[0];

  const totalDeals = Number(kpi?.total_deals || 0);
  const currentPeriodDeals = Number(kpi?.current_period_deals || 0);
  const prevPeriodDeals = Number(kpi?.prev_period_deals || 0);
  const activeDeals = Number(kpi?.active_deals || 0);
  const prevActiveDeals = Number(kpi?.prev_active_deals || 0);
  const pipelineValue = Number(kpi?.pipeline_value || 0);
  const weightedForecast = Number(kpi?.weighted_forecast || 0);

  const wonDealsTotal = Number(kpi?.won_deals_total || 0);
  const lostDealsTotal = Number(kpi?.lost_deals_total || 0);
  const currentWonDeals = Number(kpi?.current_won_deals || 0);
  const currentLostDeals = Number(kpi?.current_lost_deals || 0);
  const prevWonDeals = Number(kpi?.prev_won_deals || 0);
  const prevLostDeals = Number(kpi?.prev_lost_deals || 0);

  const currentPeriodWonValue = Number(kpi?.current_period_won_value || 0);
  const prevPeriodWonValue = Number(kpi?.prev_period_won_value || 0);
  const totalWonValue = Number(kpi?.total_won_value || 0);

  const collectedTotal = Number(fin?.collected_total || 0);
  const collectedPeriod = Number(fin?.collected_period || 0);
  const collectedPrevPeriod = Number(fin?.collected_prev_period || 0);
  const outstandingBalance = Number(fin?.outstanding_balance || 0);
  const overdueBalance = Number(fin?.overdue_balance || 0);
  const outstandingCount = Number(fin?.outstanding_count || 0);

  const totalLeads = Number(kpi?.total_leads || 0);
  const currentPeriodLeads = Number(kpi?.current_period_leads || 0);
  const prevPeriodLeads = Number(kpi?.prev_period_leads || 0);

  const currentPeriodCustomers = Number(kpi?.current_period_customers || 0);
  const prevPeriodCustomers = Number(kpi?.prev_period_customers || 0);

  const pendingTasksTotal = Number(kpi?.pending_tasks_total || 0);
  const currentPeriodPendingTasks = Number(kpi?.current_period_pending_tasks || 0);
  const prevPeriodPendingTasks = Number(kpi?.prev_period_pending_tasks || 0);

  // Win Rate = Won / (Won + Lost) on closed deals only.
  const winRate = hasPeriod
    ? calculateWinRate(currentWonDeals, currentLostDeals)
    : calculateWinRate(wonDealsTotal, lostDealsTotal);
  const prevWinRate =
    hasPeriod && prevWonDeals + prevLostDeals > 0
      ? calculateWinRate(prevWonDeals, prevLostDeals)
      : null;

  const sparklineDeals: { value: number }[] = [];
  const sparklineActiveDeals: { value: number }[] = [];
  const sparklineRevenue: { value: number }[] = [];
  const sparklineLeads: { value: number }[] = [];
  const sparklineWinRate: { value: number }[] = [];

  if (Array.isArray(sparklinesRaw) && sparklinesRaw.length > 0) {
    for (const row of sparklinesRaw) {
      sparklineDeals.push({ value: Number(row.deals_cum || 0) });
      sparklineActiveDeals.push({ value: Number(row.active_deals_count || 0) });
      sparklineRevenue.push({ value: Number(row.revenue_cum || 0) });
      sparklineLeads.push({ value: Number(row.leads_cum || 0) });
      sparklineWinRate.push({
        value: Number(
          calculateWinRate(Number(row.won_cum || 0), Number(row.lost_cum || 0)).toFixed(1)
        ),
      });
    }
  } else {
    for (let i = 0; i < sparklineBuckets.length; i++) {
      sparklineDeals.push({ value: 0 });
      sparklineActiveDeals.push({ value: 0 });
      sparklineRevenue.push({ value: 0 });
      sparklineLeads.push({ value: 0 });
      sparklineWinRate.push({ value: 0 });
    }
  }

  // Display period won deal value when a period is active; total won value for "all".
  const wonDealDisplayValue = hasPeriod ? currentPeriodWonValue : totalWonValue;

  const stats = [
    {
      title: "Revenue",
      metricKey: "wonDealValue",
      value: formatCurrency(wonDealDisplayValue, currency),
      valueAmount: wonDealDisplayValue,
      sparklineData: sparklineRevenue,
      ...calculatePeriodChange(
        currentPeriodWonValue,
        hasPeriod ? prevPeriodWonValue : null
      ),
    },
    {
      title: "Total Leads",
      metricKey: "totalLeads",
      value: (hasPeriod ? currentPeriodLeads : totalLeads).toLocaleString("en-US"),
      valueAmount: hasPeriod ? currentPeriodLeads : totalLeads,
      sparklineData: sparklineLeads,
      ...calculatePeriodChange(
        currentPeriodLeads,
        hasPeriod ? prevPeriodLeads : null
      ),
    },
    {
      title: "Active Deals",
      metricKey: "activeDeals",
      value: `${activeDeals} Deals`,
      valueAmount: activeDeals,
      sparklineData: sparklineActiveDeals,
      ...calculatePeriodChange(activeDeals, hasPeriod ? prevActiveDeals : null),
    },
    {
      title: "Win Rate",
      metricKey: "winRate",
      value: formatPercentage(winRate, 1),
      valueAmount: Number(winRate.toFixed(1)),
      sparklineData: sparklineWinRate,
      ...calculatePeriodChange(winRate, prevWinRate),
    },
    {
      title: "Total Deals",
      metricKey: "totalDeals",
      value: (hasPeriod ? currentPeriodDeals : totalDeals).toLocaleString("en-US"),
      valueAmount: hasPeriod ? currentPeriodDeals : totalDeals,
      sparklineData: sparklineDeals,
      ...calculatePeriodChange(
        currentPeriodDeals,
        hasPeriod ? prevPeriodDeals : null
      ),
    },
    {
      title: "New Customers",
      metricKey: "newCustomers",
      value: currentPeriodCustomers.toLocaleString("en-US"),
      valueAmount: currentPeriodCustomers,
      ...calculatePeriodChange(
        currentPeriodCustomers,
        hasPeriod ? prevPeriodCustomers : null
      ),
    },
    {
      title: "Pending Tasks",
      metricKey: "pendingTasks",
      value: pendingTasksTotal.toLocaleString("en-US"),
      valueAmount: pendingTasksTotal,
      ...calculatePeriodChange(
        currentPeriodPendingTasks,
        hasPeriod ? prevPeriodPendingTasks : null
      ),
    },
  ];

  const quotationActivities = recentQuotations.map((quotation) => ({
    id: `quote-${quotation.id}`,
    title: quotationActivityTitle(quotation),
    time: quotation.createdAt,
  }));
  const recentActivities = [
    ...recentDeals.map((d) => ({
      id: `deal-${d.id}`,
      title: `New deal: ${d.name}`,
      time: d.createdAt,
    })),
    ...quotationActivities,
    ...recentCompletedTasks.map((t) => ({
      id: `task-${t.id}`,
      title: `Completed: ${t.title}`,
      time: t.updatedAt,
    })),
  ]
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
    .slice(0, 5);

  const salesChartData = sparklineBuckets.map((bucket) => ({
    name: bucket.start.toLocaleDateString("en-US", bounds.period === "1m" ? { month: "short", day: "numeric", timeZone: "UTC" } : { month: "short", year: "2-digit", timeZone: "UTC" }),
    total: 0,
  }));
  for (const row of monthlySalesRaw) {
    const index = Number(row.idx) - 1;
    if (index >= 0 && index < salesChartData.length) {
      salesChartData[index].total = Number(row.total || 0);
    }
  }

  // Align target revenue with the active RevenueTarget date window (computed in one query above).
  const revenueTargetRow = revenueTargetData[0] ?? null;
  const targetValue = revenueTargetRow ? toNumber(revenueTargetRow.value) : 0;
  const targetActualRevenue =
    revenueTargetRow && targetValue > 0
      ? Number(revenueTargetRow.actual_revenue || 0)
      : collectedPeriod;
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

  const monthlyTarget = targetValue > 0 ? Math.round(targetValue / 12) : 0;
  const revenueOverview = salesChartData.map((bucket, idx) => ({
    name: bucket.name,
    target: monthlyTarget,
    revenue: salesChartData[idx].total,
  }));

  const dashboardFinancialRows = financialRows[0];
  const projectCollections = collectionRows.map((row) => ({ ...row, remaining: Number(row.remaining), overdue: Boolean(row.due_date && row.due_date < todayStart) }));
  const upcomingCollections = projectCollections.filter((row) => !row.overdue).slice(0, 5);
  const overdueCollections = projectCollections.filter((row) => row.overdue).slice(0, 5);
  const combinedRecentActivities = [
    ...recentActivities,
    ...projectActivityRows.map((event) => ({
      id: `project-event-${event.id}`,
      title: event.description || event.action.replaceAll("_", " ").toLowerCase(),
      time: event.createdAt,
    })),
  ]
    .sort((a, b) => {
      const aTime = new Date(a.time).getTime();
      const bTime = new Date(b.time).getTime();
      return bTime - aTime;
    })
    .slice(0, 5)
    .map(serializeActivity);

  // The dashboard period must not determine whether the workspace is empty.
  const hasSummaryData = totalDeals > 0 || totalLeads > 0 || totalWonValue > 0 ||
    combinedRecentActivities.length > 0 || projectStatusRows.some((row) => row._count._all > 0) ||
    Boolean(revenueTargetRow) || Boolean(dashboardFinancialRows?.invoiced);
  const hasWorkspaceData = hasSummaryData || Boolean(
    (await prisma.$queryRaw<Array<{ has_data: boolean }>>`
      SELECT (
        EXISTS (SELECT 1 FROM "Task" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL) OR
        EXISTS (SELECT 1 FROM "Meeting" WHERE "tenantId" = ${tenantId}) OR
        EXISTS (SELECT 1 FROM "Invoice" WHERE "tenantId" = ${tenantId}) OR
        EXISTS (SELECT 1 FROM "Customer" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL) OR
        EXISTS (SELECT 1 FROM "Company" WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL)
      ) AS has_data
    `)[0]?.has_data
  );

  return {
    period: bounds.period,
    periodLabel: bounds.label,
    hasWorkspaceData,
    stats,
    financialSummary: {
      wonDealValue: wonDealDisplayValue,
      totalWonDealValue: totalWonValue,
      collectedRevenue: hasPeriod ? collectedPeriod : collectedTotal,
      totalCollectedRevenue: collectedTotal,
      collectedGrowth: calculatePeriodChange(
        collectedPeriod,
        hasPeriod ? collectedPrevPeriod : null
      ),
      outstandingBalance,
      overdueBalance,
      outstandingCount,
      invoicedAmount: Number(dashboardFinancialRows?.invoiced ?? 0),
      unbilledAmount: Number(dashboardFinancialRows?.unbilled ?? 0),
      unbilledAmbiguousProjects: Number(dashboardFinancialRows?.ambiguous ?? 0),
      upcomingCollectionTotal: Number(dashboardFinancialRows?.upcoming_collections ?? 0),
      overdueCollectionTotal: Number(dashboardFinancialRows?.overdue_collections ?? 0),
      upcomingCollections,
      overdueCollections,
      projectStatusCounts: projectStatusRows.map((row) => ({ status: row.status, count: row._count._all })),
      pipelineValue,
      weightedForecast,
    },
    recentActivities: combinedRecentActivities,
    recentQuotationActivities: quotationActivities.map(serializeActivity),
    salesChartData,
    activeUsers: null,
    liveTraffic: null,
    weeklyGrowth: null,
    liveTrafficGrowth: null,
    activeUsersGrowth: null,
    revenueTarget,
    revenueOverview,
  };
}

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
