"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  fetchEmployees,
  fetchReportsData,
  createMeeting,
} from "@/shared/lib/api/crm";

export function useEmployees() {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ["employees", user?.tenantId ?? "anon"],
    queryFn: fetchEmployees,
    enabled: isAuthenticated,
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function useReports(params?: Record<string, ReturnType<typeof JSON.parse>>) {
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ["reports", user?.tenantId ?? "anon", user?.id ?? "anon", params],
    queryFn: ({ signal }) => fetchReportsData(params, { signal }),
    enabled: isAuthenticated,
    staleTime: 2 * 60 * 1000,  // Reports are heavy — cache for 2 min
    gcTime: 10 * 60 * 1000,
  });
}

// ─── Mutations ───────────────────────────────────────────────────────────────

export function useCreateMeeting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ReturnType<typeof JSON.parse>) => createMeeting(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      if (variables.taskId) {
        queryClient.invalidateQueries({ queryKey: ["tasks"] });
        queryClient.invalidateQueries({ queryKey: ["task", variables.taskId] });
      }
      if (variables.leadId) {
        queryClient.invalidateQueries({ queryKey: ["leadMeetings", variables.leadId] });
        queryClient.invalidateQueries({ queryKey: ["leadTimeline", variables.leadId] });
      }
      toast.success("Meeting scheduled successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to schedule meeting");
    },
  });
}
