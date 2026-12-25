import { startOfUtcDay } from "./periods";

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

export const OUTSTANDING_EXCLUDED_STATUSES = [
  "PAID",
  "CANCELLED",
  "VOID",
  "REFUNDED",
  "DRAFT",
] as const;

export const BILLING_EXCLUDED_STATUSES = [
  "CANCELLED",
  "VOID",
  "REFUNDED",
  "DRAFT",
] as const;

export const COLLECTED_PAYMENT_STATUS = "SUCCESS" as const;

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

export function safePercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return (numerator / denominator) * 100;
}

export function calculateWinRate(wonDeals: number, lostDeals: number): number {
  const closed = Math.max(0, wonDeals) + Math.max(0, lostDeals);
  return safePercent(Math.max(0, wonDeals), closed);
}

export function calculateLeadConversionRate(
  convertedLeads: number,
  totalLeads: number
): number {
  return safePercent(Math.max(0, convertedLeads), Math.max(0, totalLeads));
}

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
