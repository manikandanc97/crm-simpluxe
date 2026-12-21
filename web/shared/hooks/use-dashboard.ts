"use client";

import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { 
  fetchDashboardData, 
  fetchHotLeads, 
  fetchMeetings, 
  fetchNotifications, 
  fetchAiInsights,
  fetchRevenueGrowth,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  SearchService,
} from "@/shared/lib/api/crm";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useCRMStore } from "@/shared/store/useCRMStore";

export function useDashboardData(timeframeProp?: string) {
  const storeTimeframe = useCRMStore((state) => state.activeTimeframe);
  const timeframe = timeframeProp || storeTimeframe;
  const { isAuthenticated, isHydrated, user } = useAuth();
  return useQuery({
    queryKey: ["dashboardData", user?.tenantId ?? "anon", user?.id ?? "anon", timeframe],
    queryFn: () => fetchDashboardData(timeframe),
    enabled: isHydrated && isAuthenticated,
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 10 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  });
}

export function useRevenueGrowth(filter: string = "Year") {
  const { isAuthenticated, isHydrated, user } = useAuth();
  return useQuery({
    queryKey: ["revenueGrowth", user?.tenantId ?? "anon", user?.id ?? "anon", filter],
    queryFn: () => fetchRevenueGrowth(filter),
    enabled: isHydrated && isAuthenticated,
    staleTime: 3 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useHotLeads() {
  const { isAuthenticated, isHydrated, user } = useAuth();
  return useQuery({
    queryKey: ["hotLeads", user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: fetchHotLeads,
    enabled: isHydrated && isAuthenticated,
    staleTime: 3 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useMeetings() {
  const { isAuthenticated, isHydrated, user } = useAuth();
  return useQuery({
    queryKey: ["meetings", user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: fetchMeetings,
    enabled: isHydrated && isAuthenticated,
    staleTime: 3 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useNotifications() {
  const { isAuthenticated, isHydrated, user } = useAuth();
  return useQuery({
    queryKey: ["notifications", user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: fetchNotifications,
    enabled: isHydrated && isAuthenticated,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markNotificationAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markAllNotificationsAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
  });
}

export function useDeleteNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => import("@/shared/lib/api/dashboard.api").then((m) => m.deleteNotification(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
  });
}

export function useClearAllReadNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => import("@/shared/lib/api/dashboard.api").then((m) => m.clearAllReadNotifications()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
  });
}

export function useCreateTestNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => import("@/shared/lib/api/dashboard.api").then((m) => m.createTestNotification()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
  });
}

export function useAiInsights() {
  const { isAuthenticated, isHydrated, user } = useAuth();
  return useQuery({
    queryKey: ["aiInsights", user?.tenantId ?? "anon", user?.id ?? "anon"],
    queryFn: fetchAiInsights,
    enabled: isHydrated && isAuthenticated,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

// ─── Entity Hooks (canonical implementations in ./use-crm) ───────────────────

export { useLeads, useTasks, usePipeline, useCustomers } from "./use-crm";

/**
 * Hook to manage core dashboard data initialization.
 * Only fetches primary dashboard summary data while allowing individual
 * widgets to own their respective server state cleanly.
 */
export function useDashboardInitializer(timeframeProp?: string) {
  const storeTimeframe = useCRMStore((state) => state.activeTimeframe);
  const timeframe = timeframeProp || storeTimeframe;
  const { isAuthenticated, isHydrated, isInitializing: isAuthInitializing } = useAuth();
  
  // Primary dashboard data
  const dashboard = useDashboardData(timeframe);

  const isInitializing =
    !isHydrated ||
    isAuthInitializing ||
    (isAuthenticated && (dashboard.isLoading || dashboard.isPending) && !dashboard.data);

  return {
    isAuthenticated,
    isAuthInitializing,
    isInitializing,
    dashboard,
  };
}

export function useGlobalSearch(query: string) {
  const { isAuthenticated, isHydrated, user } = useAuth();
  const trimmed = query.trim();
  return useQuery({
    queryKey: ["globalSearch", user?.tenantId ?? "anon", user?.id ?? "anon", trimmed],
    queryFn: ({ signal }) => SearchService.fetchGlobalSearch(trimmed, signal),
    enabled: isHydrated && isAuthenticated && trimmed.length >= 2,
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
