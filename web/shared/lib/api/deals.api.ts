/**
 * @file shared/lib/api/deals.api.ts
 * Deals and pipeline API endpoints.
 */
import client from "./client";
import { unwrapResponse } from "./unwrap";
import { PipelineDataType, PipelineLeadType } from "@/shared/types/pipeline";

export function fetchDealsData() {
  return unwrapResponse<{ deals: unknown[] }>(client.get("/crm/deals"));
}

export function fetchPipelineData() {
  return unwrapResponse<PipelineDataType>(client.get("/crm/pipeline"));
}

export function createDeal(data: Record<string, unknown>) {
  return unwrapResponse<{ id: string }>(client.post("/crm/deals", data));
}

export function updateDeal(id: string, data: Record<string, unknown>) {
  return unwrapResponse<{ id: string }>(client.patch(`/crm/deals/${id}`, data));
}

export function deleteDeal(id: string) {
  return unwrapResponse<{ id: string }>(client.delete(`/crm/deals/${id}`));
}

export function bulkDeleteDeals(ids: string[]) {
  return unwrapResponse<{ count: number }>(client.post("/crm/deals/bulk", { ids }));
}

export function updatePipelineItem(id: string, data: Record<string, unknown>) {
  return unwrapResponse<PipelineLeadType | { id: string }>(client.patch(`/crm/pipeline/${id}`, data));
}

