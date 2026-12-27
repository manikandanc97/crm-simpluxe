import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";
import { getApiErrorMessage } from "@/shared/lib/api/error";
import {
  closeProject,
  createProjectPayment,
  updateProjectPayment,
  createProject,
  deleteProject,
  fetchProjectActivity,
  updateProjectActivityEvent,
  deleteProjectActivityEvent,
  fetchProjectById,
  fetchProjectPayments,
  reverseProjectReceipt,
  fetchProjects,
  reopenProject,
  transitionProjectStatus,
  updateProject,
} from "@/shared/lib/api/projects.api";
import type {
  CreateProjectPayload,
  ListProjectsParams,
  ProjectStatus,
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

export function useUpdateProjectActivityEvent(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      eventId,
      payload,
    }: {
      eventId: string;
      payload: { effectiveDate: string; reason?: string | null };
    }) => updateProjectActivityEvent(projectId, eventId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.activity(projectId) });
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.lists() });
      toast.success("Activity entry updated");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Unable to update activity entry"));
    },
  });
}

export function useDeleteProjectActivityEvent(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (eventId: string) => deleteProjectActivityEvent(projectId, eventId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.activity(projectId) });
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: projectQueryKeys.lists() });
      toast.success("Activity entry deleted");
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, "Unable to delete activity entry"));
    },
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
      queryClient.invalidateQueries({ queryKey: ["deals"] });
      queryClient.invalidateQueries({ queryKey: ["pipeline"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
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
