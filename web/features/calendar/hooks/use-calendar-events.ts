"use client";

import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import client from "@/shared/lib/api/client";
import { useAuth } from "@/features/auth/components/auth-provider";

export type CalendarEventRecord = ReturnType<typeof JSON.parse>;

export const CALENDAR_QUERY_KEY = ["calendar"] as const;

export function useCalendarEvents(startIso: string, endIso: string, enabled = true) {
  const { isHydrated, isAuthenticated, user } = useAuth();

  return useQuery<CalendarEventRecord[]>({
    queryKey: [...CALENDAR_QUERY_KEY, user?.tenantId, user?.id, startIso, endIso],
    queryFn: async () => {
      const res = await client.get(
        `/crm/calendar?start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}`
      );
      const data = res.data?.data || res.data;
      return Array.isArray(data) ? data : [];
    },
    enabled: enabled && isHydrated && isAuthenticated && Boolean(startIso) && Boolean(endIso),
    staleTime: 2 * 60 * 1000,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

export function useDeleteCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await client.delete(`/crm/calendar/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CALENDAR_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["meetings"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
      queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}
