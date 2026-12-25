import { startOfUtcDay } from "@/lib/server/insights/metrics";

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
