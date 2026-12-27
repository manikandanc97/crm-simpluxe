import client from "./client";
import type {
  CreateMilestonePayload,
  CreateProjectPayload,
  ListProjectsParams,
  ProjectActivityEvent,
  ProjectFinancialSummary,
  ProjectMilestone,
  ProjectPaymentSchedule,
  ProjectReceipt,
  ProjectRecord,
  ProjectStatus,
  ProjectsListResponse,
  UpdateMilestonePayload,
  UpdateProjectPayload,
} from "@/shared/types/project";

export async function fetchProjects(
  params?: ListProjectsParams
): Promise<ProjectsListResponse> {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.search) query.set("search", params.search);
  if (params?.status && params.status !== "ALL") query.set("status", params.status);
  if (params?.paymentStatus && params.paymentStatus !== "ALL") {
    query.set("paymentStatus", params.paymentStatus);
  }
  if (params?.taxBasis && params.taxBasis !== "ALL") {
    query.set("taxBasis", params.taxBasis);
  }
  if (params?.ownerId) query.set("ownerId", params.ownerId);
  if (params?.companyId) query.set("companyId", params.companyId);
  if (params?.customerId) query.set("customerId", params.customerId);
  if (params?.dealId) query.set("dealId", params.dealId);
  if (params?.sortBy) query.set("sortBy", params.sortBy);
  if (params?.sortOrder) query.set("sortOrder", params.sortOrder);

  const qs = query.toString();
  const res = await client.get<ProjectsListResponse>(
    qs ? `/crm/projects?${qs}` : "/crm/projects"
  );
  return res.data;
}

export async function fetchProjectById(id: string): Promise<ProjectRecord> {
  const res = await client.get<{ success: boolean; data: ProjectRecord }>(
    `/crm/projects/${id}`
  );
  return res.data.data;
}

export async function fetchProjectFinancials(
  id: string
): Promise<ProjectFinancialSummary> {
  const res = await client.get<{
    success: boolean;
    data: ProjectFinancialSummary;
  }>(`/crm/projects/${id}/financials`);
  return res.data.data;
}

export async function fetchProjectMilestones(
  projectId: string
): Promise<ProjectMilestone[]> {
  const res = await client.get<{
    success: boolean;
    data: ProjectMilestone[];
  }>(`/crm/projects/${projectId}/milestones`);
  return res.data.data;
}

export async function fetchProjectActivity(
  projectId: string,
  limit = 100
): Promise<ProjectActivityEvent[]> {
  const res = await client.get<{
    success: boolean;
    data: ProjectActivityEvent[];
  }>(`/crm/projects/${projectId}/activity?limit=${limit}`);
  return res.data.data;
}

export async function updateProjectActivityEvent(
  projectId: string,
  eventId: string,
  payload: { effectiveDate: string; reason?: string | null }
): Promise<ProjectActivityEvent> {
  const res = await client.patch<{
    success: boolean;
    data: ProjectActivityEvent;
  }>(`/crm/projects/${projectId}/activity/${eventId}`, payload);
  return res.data.data;
}

export async function deleteProjectActivityEvent(
  projectId: string,
  eventId: string
): Promise<{ id: string }> {
  const res = await client.delete<{
    success: boolean;
    data: { id: string };
  }>(`/crm/projects/${projectId}/activity/${eventId}`);
  return res.data.data;
}

export async function fetchProjectPayments(projectId: string): Promise<ProjectReceipt[]> {
  const res = await client.get<{ success: boolean; payments: ProjectReceipt[] }>(`/crm/projects/${projectId}/payments`);
  return res.data.payments;
}
export async function createProjectPayment(projectId: string, payload: {
  amount: string; paymentType: string; paymentMethod: string; paymentDate: string;
  referenceNumber?: string | null; notes?: string | null;
}): Promise<ProjectReceipt> {
  const res = await client.post<{ success: boolean; payment: ProjectReceipt }>(`/crm/projects/${projectId}/payments`, payload);
  return res.data.payment;
}
export async function updateProjectPayment(projectId: string, paymentId: string, payload: {
  amount: string;
  paymentType?: NonNullable<ProjectReceipt["paymentType"]>;
  paymentDate: string;
  updatedAt: string;
}): Promise<void> {
  await client.patch(`/crm/projects/${projectId}/payments/${paymentId}`, payload);
}
export async function fetchPaymentSchedules(projectId: string): Promise<ProjectPaymentSchedule[]> {
  const res = await client.get<{ success: boolean; schedules: ProjectPaymentSchedule[] }>(`/crm/projects/${projectId}/payment-schedules`);
  return res.data.schedules;
}
export async function createPaymentSchedule(projectId: string, payload: {
  name: string; amount: string; dueDate?: string | null; milestoneId?: string | null; notes?: string | null;
}): Promise<ProjectPaymentSchedule> {
  const res = await client.post<{ success: boolean; schedule: ProjectPaymentSchedule }>(`/crm/projects/${projectId}/payment-schedules`, payload);
  return res.data.schedule;
}
export async function updatePaymentSchedule(projectId: string, scheduleId: string, payload: Partial<{
  name: string; amount: string; dueDate: string | null; milestoneId: string | null; notes: string | null; status: "SCHEDULED" | "CANCELLED";
}>): Promise<ProjectPaymentSchedule> {
  const res = await client.patch<{ success: boolean; schedule: ProjectPaymentSchedule }>(`/crm/projects/${projectId}/payment-schedules/${scheduleId}`, payload);
  return res.data.schedule;
}
export async function cancelPaymentSchedule(projectId: string, scheduleId: string, reason?: string): Promise<void> {
  await client.delete(`/crm/projects/${projectId}/payment-schedules/${scheduleId}`, reason ? { data: { reason } } : undefined);
}
export async function allocateProjectReceipt(projectId: string, payload: {
  paymentId: string; invoiceId?: string | null; scheduleId?: string | null; amount: string;
}): Promise<void> {
  await client.post(`/crm/projects/${projectId}/allocations`, payload);
}
export async function removeProjectAllocation(projectId: string, allocationId: string): Promise<void> {
  await client.delete(`/crm/projects/${projectId}/allocations/${allocationId}`);
}
export async function reverseProjectReceipt(paymentId: string, reason: string): Promise<void> {
  await client.delete(`/crm/payments/${paymentId}`, { data: { reason } });
}

export async function createProject(
  payload: CreateProjectPayload
): Promise<ProjectRecord> {
  const res = await client.post<{ success: boolean; data: ProjectRecord }>(
    "/crm/projects",
    payload
  );
  return res.data.data;
}

export async function updateProject(
  id: string,
  payload: UpdateProjectPayload
): Promise<ProjectRecord> {
  const res = await client.patch<{ success: boolean; data: ProjectRecord }>(
    `/crm/projects/${id}`,
    payload
  );
  return res.data.data;
}

export async function deleteProject(id: string): Promise<{ id: string }> {
  const res = await client.delete<{
    success: boolean;
    data: { id: string; deletedAt: string | null };
  }>(`/crm/projects/${id}`);
  return res.data.data;
}

export async function transitionProjectStatus(
  id: string,
  payload: {
    status: ProjectStatus;
    reason?: string;
    effectiveDate?: string | null;
    deliveredAt?: string | null;
  }
): Promise<ProjectRecord> {
  const res = await client.post<{ success: boolean; data: ProjectRecord }>(
    `/crm/projects/${id}/status`,
    payload
  );
  return res.data.data;
}

export async function closeProject(
  id: string,
  payload: { reason?: string } = {}
): Promise<{ project: ProjectRecord; financials: ProjectFinancialSummary }> {
  const res = await client.post<{
    success: boolean;
    data: { project: ProjectRecord; financials: ProjectFinancialSummary };
  }>(`/crm/projects/${id}/close`, payload);
  return res.data.data;
}

export async function reopenProject(
  id: string,
  payload: { reason: string; targetStatus?: "COMPLETED" | "IN_PROGRESS" }
): Promise<ProjectRecord> {
  const res = await client.post<{ success: boolean; data: ProjectRecord }>(
    `/crm/projects/${id}/reopen`,
    payload
  );
  return res.data.data;
}

export async function createMilestone(
  projectId: string,
  payload: CreateMilestonePayload
): Promise<ProjectMilestone> {
  const res = await client.post<{ success: boolean; data: ProjectMilestone }>(
    `/crm/projects/${projectId}/milestones`,
    payload
  );
  return res.data.data;
}

export async function updateMilestone(
  projectId: string,
  milestoneId: string,
  payload: UpdateMilestonePayload
): Promise<ProjectMilestone> {
  const res = await client.patch<{ success: boolean; data: ProjectMilestone }>(
    `/crm/projects/${projectId}/milestones/${milestoneId}`,
    payload
  );
  return res.data.data;
}

export async function deleteMilestone(
  projectId: string,
  milestoneId: string
): Promise<{ id: string }> {
  const res = await client.delete<{ success: boolean; data: { id: string } }>(
    `/crm/projects/${projectId}/milestones/${milestoneId}`
  );
  return res.data.data;
}
