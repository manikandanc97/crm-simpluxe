"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  fetchQuotationSettings,
  removeQuotationLogo,
  saveQuotationSettings,
  uploadQuotationLogo,
} from "@/shared/lib/api/quotation-settings.api";
import type { QuotationThemeConfig } from "@/shared/lib/quotation-theme";

export const QUOTATION_SETTINGS_QUERY_KEY = ["quotation-settings"] as const;

export function useQuotationSettings(enabled = true) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: QUOTATION_SETTINGS_QUERY_KEY,
    queryFn: fetchQuotationSettings,
    enabled: isAuthenticated && enabled,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

export function useSaveQuotationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (theme: QuotationThemeConfig) => saveQuotationSettings(theme),
    onSuccess: (result) => {
      queryClient.setQueryData(QUOTATION_SETTINGS_QUERY_KEY, (prev: Record<string, unknown> | undefined) => {
        if (!prev) return prev;
        const prevBranding = prev.branding as Record<string, unknown> | undefined;
        const workspaceLogo = (prev.workspaceLogo as string | null | undefined) ?? null;
        return {
          ...prev,
          theme: result.theme,
          hasCustomTheme: true,
          branding: prevBranding
            ? {
                ...prevBranding,
                logo: result.theme.logo ?? workspaceLogo,
                accent: result.theme.accentColor,
                template: result.theme.template,
                showQuoteNumber: result.theme.showQuoteNumber,
                showCompanyLogo: result.theme.showCompanyLogo,
                showCompanyAddress: result.theme.showCompanyAddress,
                showGSTIN: result.theme.showGSTIN,
                showAuthorizedSignatory: result.theme.showAuthorizedSignatory,
                showPageNumber: result.theme.showPageNumber,
                showGeneratedDate: result.theme.showGeneratedDate,
                showQrCode: result.theme.showQrCode,
              }
            : prevBranding,
        };
      });
      queryClient.invalidateQueries({ queryKey: QUOTATION_SETTINGS_QUERY_KEY });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to save quotation theme settings");
    },
  });
}

export function useUploadQuotationLogo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => uploadQuotationLogo(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUOTATION_SETTINGS_QUERY_KEY });
      toast.success("Quotation logo uploaded");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to upload quotation logo");
    },
  });
}

export function useRemoveQuotationLogo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => removeQuotationLogo(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUOTATION_SETTINGS_QUERY_KEY });
      toast.success("Quotation logo removed");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to remove quotation logo");
    },
  });
}
