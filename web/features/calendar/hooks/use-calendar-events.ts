"use client";

import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import client from "@/shared/lib/api/client";
import { useAuth } from "@/features/auth/components/auth-provider";

export type CalendarEventType =
  | "MEETING"
  | "CALL"
  | "FOLLOW_UP"
  | "TASK"
  | "HOLIDAY"
  | "LEAVE"
  | "BIRTHDAY";

export type CalendarEventStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED" | string;
export type CalendarEventVisibility = "PRIVATE" | "TEAM" | "ORGANIZATION";

export interface CalendarEventRecord {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  location: string | null;
  description: string | null;
  meetingNotes?: string | null;
  isOnline: boolean;
  isAllDay: boolean;
  status: CalendarEventStatus;
  type: CalendarEventType;
  duration?: number;
  visibility?: CalendarEventVisibility;
  ownerId?: string | null;
  assignedToId?: string | null;
  reminderAt?: string | null;
  leadId?: string | null;
  customerId?: string | null;
  dealId?: string | null;
  quotationId?: string | null;
  assignedTo: { id: string; name: string } | null;
  relatedLead: { id: string; name: string; company: string } | null;
  relatedCustomer?: { id: string; name: string; company: string } | null;
  relatedDeal?: { id: string; title: string } | null;
  source: "meeting" | "task";
}

export interface CalendarEventInput {
  title: string;
  startTime: string;
  endTime: string;
  location?: string | null;
  description?: string | null;
  meetingNotes?: string | null;
  isOnline?: boolean;
  isAllDay?: boolean;
  type: Exclude<CalendarEventType, "TASK">;
  status?: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  visibility?: CalendarEventVisibility;
  assignedToId?: string | null;
  reminderAt?: string | null;
  leadId?: string | null;
  customerId?: string | null;
  dealId?: string | null;
  quotationId?: string | null;
}

export const CALENDAR_QUERY_KEY = ["calendar"] as const;

function invalidateCalendarDependents(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: CALENDAR_QUERY_KEY });
  queryClient.invalidateQueries({ queryKey: ["meetings"] });
  queryClient.invalidateQueries({ queryKey: ["tasks"] });
  queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
  queryClient.invalidateQueries({ queryKey: ["reports"] });
}

export function extractCalendarApiError(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null) {
    const maybeAxios = error as { response?: { data?: { message?: string } }; message?: string };
    const serverMessage = maybeAxios.response?.data?.message;
    if (typeof serverMessage === "string" && serverMessage.trim()) {
      return serverMessage;
    }
    if (typeof maybeAxios.message === "string" && maybeAxios.message.trim()) {
      return maybeAxios.message;
    }
  }
  return fallback;
}

export function useCalendarEvents(startIso: string, endIso: string, enabled = true) {
  const { isHydrated, isAuthenticated, user } = useAuth();

  return useQuery<CalendarEventRecord[]>({
    queryKey: [...CALENDAR_QUERY_KEY, user?.tenantId, user?.id, startIso, endIso],
    queryFn: async () => {
      const res = await client.get(
        `/crm/calendar?start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}`
      );
      const data = res.data?.data ?? res.data;
      return Array.isArray(data) ? data : [];
    },
    enabled: enabled && isHydrated && isAuthenticated && Boolean(startIso) && Boolean(endIso),
    staleTime: 2 * 60 * 1000,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

export function useCreateCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: CalendarEventInput): Promise<CalendarEventRecord> => {
      const res = await client.post("/crm/calendar", payload);
      return (res.data?.data ?? res.data) as CalendarEventRecord;
    },
    onSuccess: (_data, variables) => {
      invalidateCalendarDependents(queryClient);
      if (variables.leadId) {
        queryClient.invalidateQueries({ queryKey: ["leadMeetings", variables.leadId] });
        queryClient.invalidateQueries({ queryKey: ["leadTimeline", variables.leadId] });
      }
    },
  });
}

export function useUpdateCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: Partial<CalendarEventInput>;
    }): Promise<CalendarEventRecord> => {
      const res = await client.patch(`/crm/calendar/${id}`, data);
      return (res.data?.data ?? res.data) as CalendarEventRecord;
    },
    onSuccess: (_data, variables) => {
      invalidateCalendarDependents(queryClient);
      if (variables.data.leadId) {
        queryClient.invalidateQueries({ queryKey: ["leadMeetings", variables.data.leadId] });
        queryClient.invalidateQueries({ queryKey: ["leadTimeline", variables.data.leadId] });
      }
    },
  });
}

export function useDeleteCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await client.delete(`/crm/calendar/${id}`);
    },
    onSuccess: () => {
      invalidateCalendarDependents(queryClient);
    },
  });
}
