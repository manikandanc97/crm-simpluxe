"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchNotificationSettings,
  fetchWorkspaceData,
  updateNotificationSettings,
  updateWorkspaceData,
  uploadWorkspaceLogo,
} from "@/shared/lib/api/crm";

import { useAuth } from "@/features/auth/components/auth-provider";

export function useWorkspace() {
  const { isAuthenticated, token } = useAuth();
  return useQuery({
    queryKey: ["workspace", token],
    queryFn: fetchWorkspaceData,
    enabled: isAuthenticated ,
    staleTime: 5 * 60 * 1000,
  });
}

export function useUpdateWorkspace() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: updateWorkspaceData,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workspace", token] });
    },
  });
}

export function useUploadWorkspaceLogo() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: uploadWorkspaceLogo,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workspace", token] });
    },
  });
}

export function useNotificationSettings() {
  const { isAuthenticated, token } = useAuth();
  return useQuery({
    queryKey: ["settings", "notifications", token],
    queryFn: fetchNotificationSettings,
    enabled: isAuthenticated ,
    staleTime: 5 * 60 * 1000,
  });
}

export function useUpdateNotificationSettings() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  return useMutation({
    mutationFn: updateNotificationSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings", "notifications", token] });
    },
  });
}
