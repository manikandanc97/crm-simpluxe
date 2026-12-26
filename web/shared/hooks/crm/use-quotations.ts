"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  fetchQuotationsData,
  fetchQuotation,
  fetchQuotationDeals,
  type QuotationInput,
  createQuotation,
  updateQuotation,
  updateQuotationStatus,
  deleteQuotation,
} from "@/shared/lib/api/crm";

function invalidateQuotationLifecycle(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["quotations"] });
  queryClient.invalidateQueries({ queryKey: ["quotation-deals"] });
  queryClient.invalidateQueries({ queryKey: ["deals"] });
  queryClient.invalidateQueries({ queryKey: ["pipeline"] });
  queryClient.invalidateQueries({ queryKey: ["leads"] });
  queryClient.invalidateQueries({ queryKey: ["customers"] });
  queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
  queryClient.invalidateQueries({ queryKey: ["reports"] });
  queryClient.invalidateQueries({ queryKey: ["analytics"] });
}

export function useQuotations() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["quotations"],
    queryFn: fetchQuotationsData,
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

export function useCreateQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createQuotation,
    onSuccess: () => {
      invalidateQuotationLifecycle(queryClient);
      toast.success("Quotation created and linked deal synced");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to create quotation");
    },
  });
}

export function useUpdateQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: QuotationInput }) => updateQuotation(id, data),
    onSuccess: () => {
      invalidateQuotationLifecycle(queryClient);
      toast.success("Quotation updated successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update quotation");
    },
  });
}

export function useUpdateQuotationStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
      action,
    }: {
      id: string;
      status?: string;
      action?: "START_NEGOTIATION";
    }) => updateQuotationStatus(id, status, action),
    onSuccess: () => {
      invalidateQuotationLifecycle(queryClient);
      toast.success("Quotation status updated successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update quotation status");
    },
  });
}

export function useDeleteQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteQuotation(id),
    onSuccess: () => {
      invalidateQuotationLifecycle(queryClient);
      toast.success("Quotation deleted successfully");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to delete quotation");
    },
  });
}

export function useQuotation(id: string) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["quotations", id],
    queryFn: () => fetchQuotation(id),
    enabled: isAuthenticated && Boolean(id),
  });
}

export function useQuotationDeals(
  search: string,
  current: string | undefined,
  edit: boolean,
  enabled = true
) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["quotation-deals", search, current, edit],
    queryFn: () => fetchQuotationDeals(search, current, edit),
    enabled: isAuthenticated && enabled,
  });
}
