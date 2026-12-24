/**
 * @file shared/lib/api/customers.api.ts
 * Customers-related API endpoints.
 */
import client from "./client";
import { unwrapResponse } from "./unwrap";
import { CustomersDataType, CustomerType } from "@/shared/types/customer";

export interface CustomersQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}

export function fetchCustomersData(params?: CustomersQueryParams) {
  return unwrapResponse<CustomersDataType>(client.get("/crm/customers", { params }));
}

export function createCustomer(data: Partial<CustomerType>) {
  return unwrapResponse<CustomerType>(client.post("/crm/customers", data));
}

export function updateCustomer(id: string, data: Partial<CustomerType>) {
  return unwrapResponse<CustomerType>(client.patch(`/crm/customers/${id}`, data));
}

export function deleteCustomer(id: string) {
  return unwrapResponse<{ id: string }>(client.delete(`/crm/customers/${id}`));
}

export function bulkDeleteCustomers(ids: string[]) {
  return unwrapResponse<{ count: number }>(client.post("/crm/customers/bulk", { ids }));
}

