// Barrel module preserving public API after splitting metrics.ts.
export {
  normalizePeriodKey,
  resolveCustomDateRange,
  resolvePeriodBounds,
  startOfUtcDay,
  type MetricPeriodKey,
  type PeriodBounds,
} from "./metrics/periods";

export {
  aggregateInvoiceBalances,
  BILLING_EXCLUDED_STATUSES,
  calculateLeadConversionRate,
  calculatePeriodChange,
  calculateTargetAttainment,
  calculateWeightedPipeline,
  calculateWinRate,
  COLLECTED_PAYMENT_STATUS,
  OUTSTANDING_EXCLUDED_STATUSES,
  resolveInvoiceBalance,
  safePercent,
  type AttainmentResult,
  type PeriodChangeResult,
  type TrendDirection,
} from "./metrics/calculations";
