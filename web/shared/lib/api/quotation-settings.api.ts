import axios from "axios";
import client from "./client";
import type { ApiResponseType } from "@/shared/types/api";
import type { QuotationType } from "@/shared/types/quotation";
import type { QuotationThemeConfig } from "@/shared/lib/quotation-theme";

export interface QuotationSettingsPayload {
  theme: QuotationThemeConfig;
  hasCustomTheme: boolean;
  workspaceName: string;
  workspaceLogo: string | null;
  branding?: QuotationType["branding"];
  canEdit: boolean;
}

async function unwrap<T>(request: Promise<{ data: ApiResponseType<T> }>) {
  try {
    const response = await request;
    if (!response.data?.success || response.data.data === undefined) {
      throw new Error(response.data?.message || "Invalid API response.");
    }
    return response.data.data;
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      const msg = error.response?.data?.message;
      if (typeof msg === "string" && msg) throw new Error(msg);
    }
    throw error;
  }
}

export function fetchQuotationSettings() {
  return unwrap<QuotationSettingsPayload>(client.get("/crm/quotation-settings"));
}

export function saveQuotationSettings(theme: QuotationThemeConfig) {
  return unwrap<{ theme: QuotationThemeConfig; hasCustomTheme: boolean; canEdit: boolean }>(
    client.put("/crm/quotation-settings", theme)
  );
}

export function uploadQuotationLogo(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return unwrap<{ logo: string; theme: QuotationThemeConfig }>(
    client.post("/crm/quotation-settings/logo", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
  );
}

export function removeQuotationLogo() {
  return unwrap<{ logo: null; theme: QuotationThemeConfig }>(
    client.delete("/crm/quotation-settings/logo")
  );
}
