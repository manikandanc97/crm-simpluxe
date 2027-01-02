import { Prisma } from "@prisma/client";

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  assignedToId?: string;
  teamId?: string;
  pipeline?: string;
}

export interface DealSummaryRow {
  total_deals: number;
  open_deals: number;
  won_deals: number;
  lost_deals: number;
  won_deal_value: number;
  pipeline_value: number;
  weighted_forecast: number;
  monthly_revenue: Array<{ month: number; total: number }> | null;
}

export interface LeadSummaryRow {
  total_leads: number;
  open_leads: number;
  converted_leads: number;
  new_count: number;
  contacted_count: number;
  proposal_sent_count: number;
  won_count: number;
  lead_sources: Array<{ name: string; value: number }> | null;
}

export interface TeamPerfRow {
  user_id: string;
  total_deals: number;
  deals_closed: number;
  lost_deals: number;
  revenue_value: number;
  prev_revenue_value: number;
}

export interface FinanceSummaryRow {
  collected_revenue: number;
  monthly_collected: Array<{ month: number; total: number }> | null;
  outstanding_balance: number;
  overdue_balance: number;
  outstanding_count: number;
}

export interface ActivityAndTargetRow {
  completed_tasks: number;
  pending_tasks: number;
  meetings_count: number;
}

export interface TopCustomerRow {
  id: string;
  name: string;
  company: string;
  revenue: number;
}

export function joinConditions(conditions: Prisma.Sql[]): Prisma.Sql {
  return conditions.length > 0 ? Prisma.join(conditions, " ") : Prisma.empty;
}
