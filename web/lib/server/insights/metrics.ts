export type MetricPeriodKey =
  | "today"
  | "week"
  | "7d"
  | "month"
  | "quarter"
  | "year"
  | "1m"
  | "6m"
  | "1y"
  | "all";

export interface PeriodBounds {
  period: MetricPeriodKey;
  /** Inclusive lower bound (UTC). Null when period is "all". */
  start: Date | null;
  /** Exclusive upper bound (UTC). Null when period is "all". */
  end: Date | null;
  /** Inclusive lower bound of the immediately preceding equal period (UTC). */
  prevStart: Date | null;
  /** Exclusive upper bound of the immediately preceding equal period (UTC). */
  prevEnd: Date | null;
  label: string;
}

export type TrendDirection = "up" | "down" | "neutral" | "unavailable";

export interface PeriodChangeResult {
  change: string;
  positive: boolean;
  trend: TrendDirection;
  pct: number | null;
  isAvailable: boolean;
}

export interface AttainmentResult {
  percentage: number | null;
  remaining: number | null;
  onTrack: boolean;
  change: string;
  positive: boolean;
}

/**
 * Invoice statuses excluded from outstanding/receivable balance calculations.
 * DRAFT invoices are not yet issued; CANCELLED/VOID/REFUNDED are non-collectible; PAID is settled.
 */
export const OUTSTANDING_EXCLUDED_STATUSES = [
  "PAID",
  "CANCELLED",
  "VOID",
  "REFUNDED",
  "DRAFT",
] as const;

/**
 * Invoice statuses excluded from active billed/invoiced totals.
 */
export const BILLING_EXCLUDED_STATUSES = [
  "CANCELLED",
  "VOID",
  "REFUNDED",
  "DRAFT",
] as const;

/**
 * Payment status representing actually collected funds.
 */
export const COLLECTED_PAYMENT_STATUS = "SUCCESS" as const;

const PERIOD_ALIASES: Record<string, MetricPeriodKey> = {
  today: "today",
  week: "week",
  "this week": "week",
  this_week: "week",
  "last 7 days": "7d",
  "7d": "7d",
  month: "month",
  "this month": "month",
  this_month: "month",
  quarter: "quarter",
  "this quarter": "quarter",
  this_quarter: "quarter",
  year: "year",
  "1m": "1m",
  "6m": "6m",
  "1y": "1y",
  "this year": "year",
  this_year: "year",
  all: "all",
  "all time": "all",
  all_time: "all",
};

const PERIOD_LABELS: Record<MetricPeriodKey, string> = {
  today: "Today",
  week: "This Week",
  "7d": "Last 7 Days",
  month: "This Month",
  quarter: "This Quarter",
  year: "This Year",
  "1m": "1 Month",
  "6m": "6 Months",
  "1y": "1 Year",
  all: "All Time",
};

export function normalizePeriodKey(
  input?: string | null,
  fallback: MetricPeriodKey = "month"
): MetricPeriodKey {
  if (!input) return fallback;
  const normalized = input.trim().toLowerCase();
  return PERIOD_ALIASES[normalized] ?? fallback;
}

export function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

/**
 * Computes consistent UTC half-open [start, end) date bounds and the
 * immediately preceding comparison window [prevStart, prevEnd).
 */
export function resolvePeriodBounds(
  periodInput?: string | null,
  now: Date = new Date()
): PeriodBounds {
  const period = normalizePeriodKey(periodInput, "month");
  const todayStart = startOfUtcDay(now);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setUTCDate(tomorrowStart.getUTCDate() + 1);

  if (period === "all") {
    return {
      period,
      start: null,
      end: null,
      prevStart: null,
      prevEnd: null,
      label: PERIOD_LABELS.all,
    };
  }

  if (period === "1m" || period === "6m" || period === "1y") {
    const months = period === "1m" ? 1 : period === "6m" ? 6 : 12;
    const targetMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1));
    const lastDay = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0)).getUTCDate();
    const start = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth(), Math.min(now.getUTCDate(), lastDay), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds()));
    const end = new Date(now);
    const prevStart = new Date(start.getTime() - (end.getTime() - start.getTime()));
    return { period, start, end, prevStart, prevEnd: start, label: PERIOD_LABELS[period] };
  }

  if (period === "today") {
    const prevStart = new Date(todayStart);
    prevStart.setUTCDate(prevStart.getUTCDate() - 1);
    return {
      period,
      start: todayStart,
      end: tomorrowStart,
      prevStart,
      prevEnd: todayStart,
      label: PERIOD_LABELS.today,
    };
  }

  if (period === "7d") {
    const start = new Date(todayStart);
    start.setUTCDate(start.getUTCDate() - 6);
    const prevStart = new Date(start);
    prevStart.setUTCDate(prevStart.getUTCDate() - 7);
    return {
      period,
      start,
      end: tomorrowStart,
      prevStart,
      prevEnd: start,
      label: PERIOD_LABELS["7d"],
    };
  }

  if (period === "week") {
    const start = new Date(todayStart);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 7);
    const prevStart = new Date(start);
    prevStart.setUTCDate(prevStart.getUTCDate() - 7);
    return {
      period,
      start,
      end,
      prevStart,
      prevEnd: start,
      label: PERIOD_LABELS.week,
    };
  }

  if (period === "quarter") {
    const qStartMonth = Math.floor(now.getUTCMonth() / 3) * 3;
    const start = new Date(Date.UTC(now.getUTCFullYear(), qStartMonth, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), qStartMonth + 3, 1));
    const prevStart = new Date(
      Date.UTC(now.getUTCFullYear(), qStartMonth - 3, 1)
    );
    return {
      period,
      start,
      end,
      prevStart,
      prevEnd: start,
      label: PERIOD_LABELS.quarter,
    };
  }

  if (period === "year") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1));
    const prevStart = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
    return {
      period,
      start,
      end,
      prevStart,
      prevEnd: start,
      label: PERIOD_LABELS.year,
    };
  }

  // Default: month
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  );
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
  );
  const prevStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
  );
  return {
    period: "month",
    start,
    end,
    prevStart,
    prevEnd: start,
    label: PERIOD_LABELS.month,
  };
}

/**
 * Resolves explicit ISO startDate/endDate query parameters into half-open UTC bounds
 * [start, end) and an equal-length preceding comparison window.
 */
export function resolveCustomDateRange(
  startDate?: string | null,
  endDate?: string | null
): {
  start: Date | null;
  endExclusive: Date | null;
  prevStart: Date | null;
  prevEndExclusive: Date | null;
} {
  let start: Date | null = null;
  let endExclusive: Date | null = null;

  if (startDate) {
    const parsed = new Date(startDate);
    if (!Number.isNaN(parsed.getTime())) {
      start = parsed;
    }
  }

  if (endDate) {
    const parsed = new Date(endDate);
    if (!Number.isNaN(parsed.getTime())) {
      // If caller passed a date-only string (YYYY-MM-DD), advance to next UTC midnight for inclusive end day.
      if (/^\d{4}-\d{2}-\d{2}$/.test(endDate.trim())) {
        endExclusive = new Date(parsed.getTime() + 24 * 60 * 60 * 1000);
      } else {
        endExclusive = new Date(parsed.getTime() + 1);
      }
    }
  }

  if (start && endExclusive && endExclusive.getTime() > start.getTime()) {
    const spanMs = endExclusive.getTime() - start.getTime();
    return {
      start,
      endExclusive,
      prevStart: new Date(start.getTime() - spanMs),
      prevEndExclusive: start,
    };
  }

  return { start, endExclusive, prevStart: null, prevEndExclusive: null };
}

/**
 * Computes period-over-period percentage change without fabricating +100% when baseline is zero.
 */
export function calculatePeriodChange(
  currentValue: number,
  previousValue: number | null | undefined,
  digits = 1
): PeriodChangeResult {
  const current = Number.isFinite(currentValue) ? currentValue : 0;

  if (previousValue === null || previousValue === undefined) {
    return {
      change: "N/A",
      positive: false,
      trend: "unavailable",
      pct: null,
      isAvailable: false,
    };
  }

  const previous = Number.isFinite(previousValue) ? previousValue : 0;

  if (previous === 0) {
    if (current === 0) {
      return {
        change: `${(0).toFixed(digits)}%`,
        positive: false,
        trend: "neutral",
        pct: 0,
        isAvailable: true,
      };
    }
    return {
      change: "N/A",
      positive: current > 0,
      trend: "unavailable",
      pct: null,
      isAvailable: false,
    };
  }

  const delta = ((current - previous) / Math.abs(previous)) * 100;
  const rounded = Number(delta.toFixed(digits));

  if (rounded === 0) {
    return {
      change: `${(0).toFixed(digits)}%`,
      positive: false,
      trend: "neutral",
      pct: 0,
      isAvailable: true,
    };
  }

  return {
    change: `${rounded > 0 ? "+" : ""}${rounded.toFixed(digits)}%`,
    positive: rounded > 0,
    trend: rounded > 0 ? "up" : "down",
    pct: rounded,
    isAvailable: true,
  };
}

/**
 * Safe percentage division helper that never returns NaN or Infinity.
 */
export function safePercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return (numerator / denominator) * 100;
}

/**
 * Deal Win Rate = Won Deals / (Won Deals + Lost Deals) * 100.
 * Closed deals only; returns 0 when no deals are closed.
 */
export function calculateWinRate(wonDeals: number, lostDeals: number): number {
  const closed = Math.max(0, wonDeals) + Math.max(0, lostDeals);
  return safePercent(Math.max(0, wonDeals), closed);
}

/**
 * Lead Conversion Rate = Converted Leads / Total Leads * 100.
 * Kept strictly separate from Deal Win Rate.
 */
export function calculateLeadConversionRate(
  convertedLeads: number,
  totalLeads: number
): number {
  return safePercent(Math.max(0, convertedLeads), Math.max(0, totalLeads));
}

/**
 * Weighted Pipeline Forecast for open deals only.
 * Explicitly respects 0% probability instead of substituting a default.
 */
export function calculateWeightedPipeline(
  deals: Array<{ value: number; probability?: number | null; stage: string }>
): { pipelineValue: number; weightedForecast: number; openCount: number } {
  let pipelineValue = 0;
  let weightedForecast = 0;
  let openCount = 0;

  for (const deal of deals) {
    const stage = String(deal.stage || "").toUpperCase();
    if (stage === "WON" || stage === "LOST") continue;
    const value = Number.isFinite(deal.value) ? Math.max(0, deal.value) : 0;
    const rawProb =
      deal.probability === null || deal.probability === undefined
        ? 0
        : Number(deal.probability);
    const probability = Number.isFinite(rawProb)
      ? Math.min(100, Math.max(0, rawProb))
      : 0;

    openCount += 1;
    pipelineValue += value;
    weightedForecast += value * (probability / 100);
  }

  return {
    pipelineValue: Number(pipelineValue.toFixed(2)),
    weightedForecast: Number(weightedForecast.toFixed(2)),
    openCount,
  };
}

/**
 * Computes revenue target attainment without dividing percentage by 100.
 */
export function calculateTargetAttainment(
  actualRevenue: number,
  targetValue: number
): AttainmentResult {
  const actual = Number.isFinite(actualRevenue) ? Math.max(0, actualRevenue) : 0;
  const target = Number.isFinite(targetValue) ? Math.max(0, targetValue) : 0;

  if (target <= 0) {
    return {
      percentage: null,
      remaining: null,
      onTrack: false,
      change: "N/A",
      positive: false,
    };
  }

  const pct = (actual / target) * 100;
  const rounded = Number(pct.toFixed(1));
  return {
    percentage: rounded,
    remaining: Number(Math.max(0, target - actual).toFixed(2)),
    onTrack: pct >= 100,
    change: `${Math.round(pct)}%`,
    positive: pct >= 100,
  };
}

/**
 * Computes effective invoice balance respecting explicit 0 balances and terminal statuses.
 */
export function resolveInvoiceBalance(invoice: {
  status: string;
  totalAmount?: number | string | null;
  amount?: number | string | null;
  paidAmount?: number | string | null;
  balanceAmount?: number | string | null;
}): number {
  const status = String(invoice.status || "").toUpperCase();
  if (
    status === "PAID" ||
    status === "CANCELLED" ||
    status === "VOID" ||
    status === "REFUNDED"
  ) {
    return 0;
  }

  const total = Number(invoice.totalAmount ?? invoice.amount ?? 0) || 0;
  const paid = Number(invoice.paidAmount ?? 0) || 0;

  if (
    invoice.balanceAmount !== null &&
    invoice.balanceAmount !== undefined &&
    Number.isFinite(Number(invoice.balanceAmount))
  ) {
    return Math.max(0, Number(invoice.balanceAmount));
  }

  return Math.max(0, Number((total - paid).toFixed(2)));
}

/**
 * Aggregates invoice financial summary across any number of invoices (including >50).
 */
export function aggregateInvoiceBalances(
  invoices: Array<{
    status: string;
    totalAmount?: number | string | null;
    amount?: number | string | null;
    paidAmount?: number | string | null;
    balanceAmount?: number | string | null;
    dueDate?: Date | string | null;
  }>,
  todayStart: Date = startOfUtcDay(new Date())
): {
  totalInvoiced: number;
  totalPaid: number;
  totalPending: number;
  totalOverdue: number;
  totalOutstanding: number;
  paidCount: number;
  pendingCount: number;
  overdueCount: number;
  outstandingCount: number;
} {
  let totalInvoiced = 0;
  let totalPaid = 0;
  let totalPending = 0;
  let totalOverdue = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let overdueCount = 0;

  const excludedBilling = new Set<string>(BILLING_EXCLUDED_STATUSES);
  const excludedOutstanding = new Set<string>(OUTSTANDING_EXCLUDED_STATUSES);

  for (const inv of invoices) {
    const status = String(inv.status || "").toUpperCase();
    const total = Number(inv.totalAmount ?? inv.amount ?? 0) || 0;
    const paid = Number(inv.paidAmount ?? 0) || 0;
    const balance = resolveInvoiceBalance(inv);

    if (!excludedBilling.has(status)) {
      totalInvoiced += total;
      totalPaid += paid;
    }

    if (status === "PAID") {
      paidCount += 1;
    }

    if (!excludedOutstanding.has(status) && balance > 0) {
      const due = inv.dueDate ? new Date(inv.dueDate) : null;
      const isOverdue = due !== null && !Number.isNaN(due.getTime()) && due < todayStart;
      if (isOverdue) {
        totalOverdue += balance;
        overdueCount += 1;
      } else {
        totalPending += balance;
        pendingCount += 1;
      }
    }
  }

  return {
    totalInvoiced: Number(totalInvoiced.toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    totalPending: Number(totalPending.toFixed(2)),
    totalOverdue: Number(totalOverdue.toFixed(2)),
    totalOutstanding: Number((totalPending + totalOverdue).toFixed(2)),
    paidCount,
    pendingCount,
    overdueCount,
    outstandingCount: pendingCount + overdueCount,
  };
}
