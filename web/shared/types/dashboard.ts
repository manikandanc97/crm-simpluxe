// dashboard types

import { MetricCardType } from "./common";

export type StatCardType = MetricCardType;

export interface DashboardStatType {
  title: string;
  value: string;
  valueAmount?: number;
  change: string;
  positive: boolean;
}

export interface ActivityType {
  id: string;
  title: string;
  time: string;
}

export interface SalesChartPointType {
  name: string;
  value: number;
}

export interface DashboardDataType {
  hasWorkspaceData?: boolean;
  stats: StatCardType[];
  recentActivities: ActivityType[];
  recentQuotationActivities?: ActivityType[];
  salesChartData: SalesChartPointType[];
  revenueOverview?: Array<{ name: string; target: number; revenue: number }>;
  activeUsers?: number;
  liveTraffic?: number;
  weeklyGrowth?: number;
  liveTrafficGrowth?: number;
  activeUsersGrowth?: number;
  revenueTarget?: ReturnType<typeof JSON.parse>; // We can use 'any' or import RevenueTargetType
  financialSummary?: {
    invoicedAmount: number;
    outstandingBalance: number;
    unbilledAmount: number;
    unbilledAmbiguousProjects: number;
    upcomingCollectionTotal: number;
    overdueCollectionTotal: number;
    upcomingCollections: Array<{ id: string; project_id: string; project_name: string; name: string; due_date: string | Date | null; remaining: number; overdue: boolean }>;
    overdueCollections: Array<{ id: string; project_id: string; project_name: string; name: string; due_date: string | Date | null; remaining: number; overdue: boolean }>;
    projectStatusCounts: Array<{ status: string; count: number }>;
  };
}
