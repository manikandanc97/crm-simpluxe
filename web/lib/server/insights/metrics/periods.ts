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
    const lastDay = new Date(
      Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0)
    ).getUTCDate();
    const start = new Date(
      Date.UTC(
        targetMonth.getUTCFullYear(),
        targetMonth.getUTCMonth(),
        Math.min(now.getUTCDate(), lastDay),
        now.getUTCHours(),
        now.getUTCMinutes(),
        now.getUTCSeconds(),
        now.getUTCMilliseconds()
      )
    );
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
    const prevStart = new Date(Date.UTC(now.getUTCFullYear(), qStartMonth - 3, 1));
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

  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return {
    period: "month",
    start,
    end,
    prevStart,
    prevEnd: start,
    label: PERIOD_LABELS.month,
  };
}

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
