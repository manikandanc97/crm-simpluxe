import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";
import { getApiErrorMessage } from "@/shared/lib/api/error";
import {
  closeProject,
  createPaymentSchedule,
  createProjectPayment,
  updateProjectPayment,
  createMilestone,
  createProject,
  deleteMilestone,
  deleteProject,
  fetchProjectActivity,
  fetchProjectById,
  fetchProjectFinancials,
  fetchProjectMilestones,
  fetchProjectPayments,
  fetchPaymentSchedules,
  allocateProjectReceipt,
  cancelPaymentSchedule,
  removeProjectAllocation,
  reverseProjectReceipt,
  updatePaymentSchedule,
  fetchProjects,
  reopenProject,
  transitionProjectStatus,
  updateMilestone,
  updateProject,
} from "@/shared/lib/api/projects.api";
import type {
  CreateMilestonePayload,
  CreateProjectPayload,
  ListProjectsParams,
  ProjectStatus,
  UpdateMilestonePayload,
  UpdateProjectPayload,
} from "@/shared/types/project";

export const projectQueryKeys = {
  all: ["projects"] as const,
  lists: () => [...projectQueryKeys.all, "list"] as const,
  list: (params?: ListProjectsParams) => [...projectQueryKeys.lists(), params ?? {}] as const,
  details: () => [...projectQueryKeys.all, "detail"] as const,
  detail: (id: string) => [...projectQueryKeys.details(), id] as const,
  financials: (id: string) => [...projectQueryKeys.detail(id), "financials"] as const,
  milestones: (id: string) => [...projectQueryKeys.detail(id), "milestones"] as const,
  activity: (id: string) => [...projectQueryKeys.detail(id), "activity"] as const,
  payments: (id: string) => [...projectQueryKeys.detail(id), "payments"] as const,
  schedules: (id: string) => [...projectQueryKeys.detail(id), "payment-schedules"] as const,
};

function invalidateFinancialViews(queryClient: ReturnType<typeof useQueryClient>, projectId: string) {
  invalidateProjectScope(queryClient, projectId);
  queryClient.invalidateQueries({ queryKey: projectQueryKeys.payments(projectId) });
  queryClient.invalidateQueries({ queryKey: projectQueryKeys.schedules(projectId) });
  queryClient.invalidateQueries({ queryKey: ["crm-invoices"] });
  queryClient.invalidateQueries({ queryKey: ["crm-invoice-detail"] });
  queryClient.invalidateQueries({ queryKey: ["customers"] });
  queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
  queryClient.invalidateQueries({ queryKey: ["reports"] });
  queryClient.invalidateQueries({ queryKey: ["analytics"] });
}

export function useProjectPayments(id: string, enabled = true) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({ queryKey: [...projectQueryKeys.payments(id), user?.tenantId ?? "anon", user?.id ?? "anon"], queryFn: () => fetchProjectPayments(id), enabled: isAuthenticated && enabled && Boolean(id), staleTime: 15_000 });
}
export function useProjectPaymentSchedules(id: string, enabled = true) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({ queryKey: [...projectQueryKeys.schedules(id), user?.tenantId ?? "anon", user?.id ?? "anon"], queryFn: () => fetchPaymentSchedules(id), enabled: isAuthenticated && enabled && Boolean(id), staleTime: 15_000 });
}
export function useCreateProjectPayment(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof createProjectPayment>[1]) => createProjectPayment(projectId, payload),
    onSuccess: () => {
      invalidateFinancialViews(queryClient, projectId);
      toast.success("Payment recorded successfully");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to record payment")),
  });
}
export function useUpdateProjectPayment(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, payload }: { paymentId: string; payload: Parameters<typeof updateProjectPayment>[2] }) =>
      updateProjectPayment(projectId, paymentId, payload),
    onSuccess: () => {
      invalidateFinancialViews(queryClient, projectId);
      toast.success("Payment updated successfully");
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.payments(projectId) });
      toast.error(getApiErrorMessage(error, "Unable to update payment"));
    },
  });
}
export function useCreatePaymentSchedule(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof createPaymentSchedule>[1]) => createPaymentSchedule(projectId, payload),
    onSuccess: () => {
      invalidateFinancialViews(queryClient, projectId);
      toast.success("Payment schedule added successfully");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to add payment schedule")),
  });
}
export function useUpdatePaymentSchedule(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scheduleId, payload }: { scheduleId: string; payload: Parameters<typeof updatePaymentSchedule>[2] }) =>
      updatePaymentSchedule(projectId, scheduleId, payload),
    onSuccess: () => {
      invalidateFinancialViews(queryClient, projectId);
      toast.success("Payment schedule updated successfully");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to update payment schedule")),
  });
}
export function useCancelPaymentSchedule(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scheduleId, reason }: { scheduleId: string; reason?: string }) =>
      cancelPaymentSchedule(projectId, scheduleId, reason),
    onSuccess: () => {
      invalidateFinancialViews(queryClient, projectId);
      toast.success("Payment schedule cancelled");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to cancel payment schedule")),
  });
}
export function useAllocateProjectReceipt(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof allocateProjectReceipt>[1]) => allocateProjectReceipt(projectId, payload),
    onSuccess: () => {
      invalidateFinancialViews(queryClient, projectId);
      toast.success("Receipt allocated successfully");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to allocate receipt")),
  });
}
export function useRemoveProjectAllocation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (allocationId: string) => removeProjectAllocation(projectId, allocationId),
    onSuccess: () => {
      invalidateFinancialViews(queryClient, projectId);
      toast.success("Allocation removed");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to remove allocation")),
  });
}
export function useReverseProjectReceipt(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: string; reason: string }) => reverseProjectReceipt(paymentId, reason),
    onSuccess: () => {
      invalidateFinancialViews(queryClient, projectId);
      toast.success("Receipt reversed successfully");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Unable to reverse receipt")),
  });
}

export function useProjects(params?: ListProjectsParams) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: [...projectQueryKeys.list(params), user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: () => fetchProjects(params),
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
  });
}

export function useProjectDetail(id: string | null | undefined) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: [...projectQueryKeys.detail(id || ""), user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: () => fetchProjectById(id!),
    enabled: isAuthenticated && Boolean(id),
    staleTime: 30 * 1000,
  });
}

export function useProjectFinancials(
  id: string | null | undefined,
  enabled = true
) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: [...projectQueryKeys.financials(id || ""), user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: () => fetchProjectFinancials(id!),
    enabled: isAuthenticated && Boolean(id) && enabled,
    staleTime: 30 * 1000,
  });
}

export function useProjectMilestones(
  id: string | null | undefined,
  enabled = true
) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: [...projectQueryKeys.milestones(id || ""), user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: () => fetchProjectMilestones(id!),
    enabled: isAuthenticated && Boolean(id) && enabled,
    staleTime: 30 * 1000,
  });
}

export function useProjectActivity(
  id: string | null | undefined,
  enabled = true
) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: [...projectQueryKeys.activity(id || ""), user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: () => fetchProjectActivity(id!),
    enabled: isAuthenticated && Boolean(id) && enabled,
    staleTime: 15 * 1000,
  });
}

function invalidateProjectScope(
  queryClient: ReturnType<typeof useQueryClient>,
  projectId?: string
) {
  queryClient.invalidateQueries({ queryKey: projectQueryKeys.lists() });
  if (projectId) {
    queryClient.invalidateQueries({ queryKey: projectQueryKeys.detail(projectId) });
    queryClient.invalidateQueries({ queryKey: projectQueryKeys.financials(projectId) });
    queryClient.invalidateQueries({ queryKey: projectQueryKeys.milestones(projectId) });
    queryClient.invalidateQueries({ queryKey: projectQueryKeys.activity(projectId) });
  }
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateProjectPayload) => createProject(payload),
    onSuccess: (created) => {
      invalidateProjectScope(queryClient, created.id);
      queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
      toast.success("Project created successfully");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Failed to create project"));
    },
  });
}

export function useUpdateProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateProjectPayload) => updateProject(projectId, payload),
    onSuccess: () => {
      invalidateProjectScope(queryClient, projectId);
      toast.success("Project updated successfully");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Failed to update project"));
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) => deleteProject(projectId),
    onSuccess: (_, projectId) => {
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.lists() });
      queryClient.removeQueries({ queryKey: projectQueryKeys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
      toast.success("Project deleted");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Failed to delete project"));
    },
  });
}

export function useTransitionProjectStatus(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      status: ProjectStatus;
      reason?: string;
      effectiveDate?: string | null;
      deliveredAt?: string | null;
    }) => transitionProjectStatus(projectId, payload),
    onSuccess: () => {
      invalidateProjectScope(queryClient, projectId);
      toast.success("Project status updated");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Failed to update project status"));
    },
  });
}

export function useCloseProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { reason?: string }) => closeProject(projectId, payload),
    onSuccess: () => {
      invalidateProjectScope(queryClient, projectId);
      toast.success("Project closed successfully");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Project cannot be closed yet"));
    },
  });
}

export function useReopenProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      reason: string;
      targetStatus?: "COMPLETED" | "IN_PROGRESS";
    }) => reopenProject(projectId, payload),
    onSuccess: () => {
      invalidateProjectScope(queryClient, projectId);
      toast.success("Project reopened");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Failed to reopen project"));
    },
  });
}

export function useCreateMilestone(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateMilestonePayload) =>
      createMilestone(projectId, payload),
    onSuccess: () => {
      invalidateProjectScope(queryClient, projectId);
      toast.success("Milestone created");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Failed to create milestone"));
    },
  });
}

export function useUpdateMilestone(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      milestoneId,
      payload,
    }: {
      milestoneId: string;
      payload: UpdateMilestonePayload;
    }) => updateMilestone(projectId, milestoneId, payload),
    onSuccess: () => {
      invalidateProjectScope(queryClient, projectId);
      toast.success("Milestone updated");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Failed to update milestone"));
    },
  });
}

export function useDeleteMilestone(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (milestoneId: string) => deleteMilestone(projectId, milestoneId),
    onSuccess: () => {
      invalidateProjectScope(queryClient, projectId);
      toast.success("Milestone deleted");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Failed to delete milestone"));
    },
  });
}
