/**
 * @file shared/lib/api/employees.api.ts
 * Minimal employees lookup endpoint retained for Task assignee selection.
 */
import client from "./client";
import type { ApiResponseType } from "@/shared/types/api";
import type { EmployeeType } from "@/shared/types/employee";

export async function fetchEmployees(): Promise<{ employees: EmployeeType[] }> {
  const response = await client.get<ApiResponseType<{ employees: EmployeeType[] }>>("/employees");
  if (!response.data?.success || response.data.data === undefined) {
    throw new Error(response.data?.message || "Invalid API response.");
  }
  return response.data.data;
}
