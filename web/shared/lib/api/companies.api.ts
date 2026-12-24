/**
 * @file shared/lib/api/companies.api.ts
 * Companies-related API endpoints.
 */
import client from "./client";
import { unwrapResponse } from "./unwrap";

export interface CompanyType {
  id: string;
  name: string;
  domain?: string | null;
  [key: string]: unknown;
}

export function fetchCompaniesData() {
  return unwrapResponse<{ companies: CompanyType[] }>(client.get("/crm/companies"));
}

export function createCompany(data: Record<string, unknown>) {
  return unwrapResponse<{ id: string }>(client.post("/crm/companies", data));
}

export function updateCompany(id: string, data: Record<string, unknown>) {
  return unwrapResponse<{ id: string }>(client.patch(`/crm/companies/${id}`, data));
}

export function deleteCompany(id: string) {
  return unwrapResponse<{ id: string }>(client.delete(`/crm/companies/${id}`));
}

export function bulkDeleteCompanies(ids: string[]) {
  return unwrapResponse<{ count: number }>(client.post("/crm/companies/bulk", { ids }));
}

export function reassignIndustry(oldIndustry: string, newIndustry: string) {
  return unwrapResponse<{ count: number }>(
    client.post("/crm/companies/reassign-industry", { oldIndustry, newIndustry })
  );
}

export function mergeCompanies(primaryId: string, secondaryId: string) {
  return unwrapResponse<{ success: boolean; primaryId: string; secondaryId: string }>(
    client.post("/crm/companies/merge", { primaryId, secondaryId })
  );
}

