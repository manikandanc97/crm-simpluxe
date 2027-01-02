/**
 * @file shared/lib/api/reports.api.ts
 * Reports and analytics API endpoints.
 */
import client from "./client";
import { unwrapResponse } from "./unwrap";
import { ReportsDataType } from "@/shared/types/report";
import { AnalyticsDataType } from "@/shared/types/analytics";

function ensureArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function normalizeReportsData(data: ReportsDataType): ReportsDataType {
  return {
    financialSummary: data?.financialSummary ?? null,
    stats: ensureArray(data?.stats),
    revenueChart: ensureArray(data?.revenueChart),
    conversionChart: ensureArray(data?.conversionChart),
    performance: ensureArray(data?.performance),
    funnel: ensureArray(data?.funnel),
    activityHeatmap: ensureArray(data?.activityHeatmap),
    insights: ensureArray(data?.insights),
    revenueTarget: data?.revenueTarget ?? null,
    leadSources: ensureArray(data?.leadSources),
    topCustomers: ensureArray(data?.topCustomers),
    recentActivities: ensureArray(data?.recentActivities),
    upcomingFollowUps: ensureArray(data?.upcomingFollowUps),
    salesActivities: ensureArray(data?.salesActivities),
  };
}

export async function fetchReportsData(
  params?: Record<string, string | number | boolean>,
  options?: { signal?: AbortSignal }
) {
  const entries = params
    ? Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
    : [];
  const query =
    entries.length > 0
      ? "?" + new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString()
      : "";
  return normalizeReportsData(
    await unwrapResponse<ReportsDataType>(
      client.get(`/crm/reports${query}`, options?.signal ? { signal: options.signal } : undefined)
    )
  );
}

export function fetchAnalyticsData(filter?: string) {
  const query = filter ? `?filter=${encodeURIComponent(filter)}` : "";
  return unwrapResponse<AnalyticsDataType>(client.get(`/crm/analytics${query}`));
}
