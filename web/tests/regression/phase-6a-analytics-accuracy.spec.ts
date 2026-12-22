import { expect, test } from "@playwright/test";
import {
  aggregateInvoiceBalances,
  calculateLeadConversionRate,
  calculatePeriodChange,
  calculateTargetAttainment,
  calculateWeightedPipeline,
  calculateWinRate,
  resolveCustomDateRange,
  resolveInvoiceBalance,
  resolvePeriodBounds,
  safePercent,
} from "../../lib/server/insights/metrics";

test.describe("Phase 6A: Analytics & Financial Accuracy", () => {
  test("handles empty datasets without NaN, Infinity, or fabricated growth", () => {
    expect(calculateWinRate(0, 0)).toBe(0);
    expect(calculateLeadConversionRate(0, 0)).toBe(0);
    expect(safePercent(10, 0)).toBe(0);
    expect(safePercent(0, 0)).toBe(0);

    const weighted = calculateWeightedPipeline([]);
    expect(weighted).toEqual({
      pipelineValue: 0,
      weightedForecast: 0,
      openCount: 0,
    });

    const invoices = aggregateInvoiceBalances([], new Date("2026-12-21T00:00:00.000Z"));
    expect(invoices).toEqual({
      totalInvoiced: 0,
      totalPaid: 0,
      totalPending: 0,
      totalOverdue: 0,
      totalOutstanding: 0,
      paidCount: 0,
      pendingCount: 0,
      overdueCount: 0,
      outstandingCount: 0,
    });

    const target = calculateTargetAttainment(0, 0);
    expect(target.percentage).toBeNull();
    expect(target.remaining).toBeNull();
    expect(target.change).toBe("N/A");
    expect(target.onTrack).toBe(false);

    const zeroChange = calculatePeriodChange(0, 0);
    expect(zeroChange.change).toBe("0.0%");
    expect(zeroChange.trend).toBe("neutral");
    expect(zeroChange.isAvailable).toBe(true);
  });

  test("period-over-period growth avoids fabricated +100% when baseline is zero or missing", () => {
    const fromZero = calculatePeriodChange(5000, 0);
    expect(fromZero.change).toBe("N/A");
    expect(fromZero.pct).toBeNull();
    expect(fromZero.trend).toBe("unavailable");
    expect(fromZero.isAvailable).toBe(false);

    const missingPrev = calculatePeriodChange(5000, null);
    expect(missingPrev.change).toBe("N/A");
    expect(missingPrev.isAvailable).toBe(false);

    const positiveGrowth = calculatePeriodChange(150, 100);
    expect(positiveGrowth.change).toBe("+50.0%");
    expect(positiveGrowth.positive).toBe(true);
    expect(positiveGrowth.trend).toBe("up");

    const negativeGrowth = calculatePeriodChange(75, 100);
    expect(negativeGrowth.change).toBe("-25.0%");
    expect(negativeGrowth.positive).toBe(false);
    expect(negativeGrowth.trend).toBe("down");
  });

  test("uses UTC half-open [start, end) date boundaries consistently", () => {
    const now = new Date("2026-12-21T23:55:00.000Z");

    const month = resolvePeriodBounds("month", now);
    expect(month.start?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(month.end?.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(month.prevStart?.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(month.prevEnd?.toISOString()).toBe("2026-12-01T00:00:00.000Z");

    const quarter = resolvePeriodBounds("this_quarter", now);
    expect(quarter.start?.toISOString()).toBe("2026-10-01T00:00:00.000Z");
    expect(quarter.end?.toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(quarter.prevStart?.toISOString()).toBe("2026-07-01T00:00:00.000Z");

    const year = resolvePeriodBounds("year", now);
    expect(year.start?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(year.end?.toISOString()).toBe("2027-01-01T00:00:00.000Z");

    const all = resolvePeriodBounds("all", now);
    expect(all.start).toBeNull();
    expect(all.end).toBeNull();
    expect(all.prevStart).toBeNull();

    // Date-only endDate includes the entire final UTC day without overlapping the next day.
    const custom = resolveCustomDateRange("2026-12-01", "2026-12-10");
    expect(custom.start?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(custom.endExclusive?.toISOString()).toBe("2026-12-11T00:00:00.000Z");
    expect(custom.prevStart?.toISOString()).toBe("2026-11-21T00:00:00.000Z");
    expect(custom.prevEndExclusive?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  test("dashboard rolling periods include the full requested history", () => {
    const now = new Date("2026-03-31T12:30:00.000Z");
    expect(resolvePeriodBounds("1m", now).start?.toISOString()).toBe("2026-02-28T12:30:00.000Z");
    expect(resolvePeriodBounds("6m", now).start?.toISOString()).toBe("2025-09-30T12:30:00.000Z");
    expect(resolvePeriodBounds("1y", now).start?.toISOString()).toBe("2025-03-31T12:30:00.000Z");
    expect(resolvePeriodBounds("1y", now).end?.toISOString()).toBe(now.toISOString());
    expect(resolvePeriodBounds("all", now).start).toBeNull();
  });

  test("keeps deal win rate separate from lead conversion and weights open pipeline accurately", () => {
    // 3 won, 1 lost, 10 open => win rate is 3/(3+1) = 75%, NOT 3/14.
    expect(calculateWinRate(3, 1)).toBe(75);
    // 2 converted out of 10 leads => 20%.
    expect(calculateLeadConversionRate(2, 10)).toBe(20);

    const pipeline = calculateWeightedPipeline([
      { stage: "NEW", value: 1000, probability: 0 }, // explicit 0% must stay 0, not 10%
      { stage: "PROPOSAL", value: 2000, probability: 50 }, // weighted = 1000
      { stage: "NEGOTIATION", value: 1000, probability: 120 }, // clamped to 100% => 1000
      { stage: "WON", value: 5000, probability: 100 }, // excluded (closed)
      { stage: "LOST", value: 3000, probability: 0 }, // excluded (closed)
    ]);
    expect(pipeline).toEqual({
      pipelineValue: 4000,
      weightedForecast: 2000,
      openCount: 3,
    });
  });

  test("computes target attainment percentage accurately (no /100 bug)", () => {
    const half = calculateTargetAttainment(50000, 100000);
    expect(half.percentage).toBe(50);
    expect(half.remaining).toBe(50000);
    expect(half.change).toBe("50%");
    expect(half.onTrack).toBe(false);

    const exceeded = calculateTargetAttainment(125000, 100000);
    expect(exceeded.percentage).toBe(125);
    expect(exceeded.remaining).toBe(0);
    expect(exceeded.change).toBe("125%");
    expect(exceeded.onTrack).toBe(true);
    expect(exceeded.positive).toBe(true);
  });

  test("handles partial payments and excludes draft/void/cancelled/refunded invoices", () => {
    const today = new Date("2026-12-21T00:00:00.000Z");

    // Explicit 0 balance on PAID invoice must remain 0.
    expect(
      resolveInvoiceBalance({
        status: "PAID",
        totalAmount: 1000,
        paidAmount: 1000,
        balanceAmount: 0,
      })
    ).toBe(0);

    // Partial payment: 400 paid of 1000 => 600 remaining.
    expect(
      resolveInvoiceBalance({
        status: "PARTIALLY_PAID",
        totalAmount: 1000,
        paidAmount: 400,
        balanceAmount: 600,
      })
    ).toBe(600);

    const summary = aggregateInvoiceBalances(
      [
        {
          status: "PARTIALLY_PAID",
          totalAmount: 1000,
          paidAmount: 400,
          balanceAmount: 600,
          dueDate: "2026-12-25T00:00:00.000Z", // pending
        },
        {
          status: "SENT",
          totalAmount: 500,
          paidAmount: 0,
          balanceAmount: 500,
          dueDate: "2026-12-10T00:00:00.000Z", // overdue
        },
        {
          status: "PAID",
          totalAmount: 2000,
          paidAmount: 2000,
          balanceAmount: 0,
          dueDate: "2026-12-01T00:00:00.000Z",
        },
        {
          status: "DRAFT",
          totalAmount: 9999,
          paidAmount: 0,
          balanceAmount: 9999,
          dueDate: "2026-12-01T00:00:00.000Z",
        },
        {
          status: "CANCELLED",
          totalAmount: 8888,
          paidAmount: 0,
          balanceAmount: 8888,
          dueDate: "2026-12-01T00:00:00.000Z",
        },
        {
          status: "VOID",
          totalAmount: 7777,
          paidAmount: 0,
          balanceAmount: 7777,
          dueDate: "2026-12-01T00:00:00.000Z",
        },
        {
          status: "REFUNDED",
          totalAmount: 6666,
          paidAmount: 6666,
          balanceAmount: 0,
          dueDate: "2026-12-01T00:00:00.000Z",
        },
      ],
      today
    );

    expect(summary).toEqual({
      totalInvoiced: 3500,
      totalPaid: 2400,
      totalPending: 600,
      totalOverdue: 500,
      totalOutstanding: 1100,
      paidCount: 1,
      pendingCount: 1,
      overdueCount: 1,
      outstandingCount: 2,
    });
  });

  test("aggregates datasets exceeding 50 invoices completely without truncation", () => {
    const today = new Date("2026-12-21T00:00:00.000Z");
    const invoices = Array.from({ length: 75 }, (_, i) => {
      if (i < 30) {
        return {
          status: "SENT",
          totalAmount: 100,
          paidAmount: 0,
          balanceAmount: 100,
          dueDate: "2026-12-10T00:00:00.000Z", // overdue
        };
      }
      if (i < 65) {
        return {
          status: "PARTIALLY_PAID",
          totalAmount: 200,
          paidAmount: 50,
          balanceAmount: 150,
          dueDate: "2026-12-30T00:00:00.000Z", // pending
        };
      }
      return {
        status: "PAID",
        totalAmount: 300,
        paidAmount: 300,
        balanceAmount: 0,
        dueDate: "2026-12-01T00:00:00.000Z",
      };
    });

    const summary = aggregateInvoiceBalances(invoices, today);
    // Overdue: 30 * 100 = 3000
    // Pending: 35 * 150 = 5250
    // Paid: 10 * 300 = 3000 + 35 * 50 = 1750 => 4750
    // Invoiced: 30*100 + 35*200 + 10*300 = 13000
    expect(summary.overdueCount).toBe(30);
    expect(summary.totalOverdue).toBe(3000);
    expect(summary.pendingCount).toBe(35);
    expect(summary.totalPending).toBe(5250);
    expect(summary.outstandingCount).toBe(65);
    expect(summary.totalOutstanding).toBe(8250);
    expect(summary.paidCount).toBe(10);
    expect(summary.totalPaid).toBe(4750);
    expect(summary.totalInvoiced).toBe(13000);
  });
});
