/**
 * @file shared/lib/api/quotations.api.ts
 * Quotations API endpoints.
 */
import axios from "axios";
import client from "./client";
import { ApiResponseType } from "@/shared/types/api";
import { QuotationsDataType, QuotationType } from "@/shared/types/quotation";

async function unwrapResponse<T>(request: Promise<{ data: ApiResponseType<T> }>) {
  try {
    const response = await request;
    if (!response.data?.success || response.data.data === undefined) {
      throw new Error(response.data?.message || "Invalid API response.");
    }
    return response.data.data;
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      const msg = error.response?.data?.message;
      if (msg) {
        if (typeof msg === "string") throw new Error(msg);
        else if (typeof msg === "object" && msg !== null) {
          throw new Error((msg as { message?: string }).message || JSON.stringify(msg));
        }
      }
    }
    throw error;
  }
}

export function fetchQuotationsData() {
  return unwrapResponse<QuotationsDataType>(client.get("/crm/quotations"));
}

export function createQuotation(data: QuotationInput) {
  return unwrapResponse<QuotationType>(client.post("/crm/quotations", data));
}

export function updateQuotation(id: string, data: QuotationInput) {
  return unwrapResponse<QuotationType>(client.patch(`/crm/quotations/${id}`, data));
}

export function deleteQuotation(id: string) {
  return unwrapResponse<{ id: string }>(client.delete(`/crm/quotations/${id}`));
}

export function updateQuotationStatus(
  id: string,
  status?: string,
  action?: "START_NEGOTIATION"
) {
  return unwrapResponse<QuotationType>(
    client.patch(`/crm/quotations/${id}/status`, {
      ...(status ? { status } : {}),
      ...(action ? { action } : {}),
    })
  );
}

export type QuotationInput = Omit<Partial<QuotationType>, "validTill"> & {
  validTill?: string | null;
  createRevision?: boolean;
  startNegotiation?: boolean;
};

export function fetchQuotation(id: string) {
  return unwrapResponse<QuotationType>(client.get("/crm/quotations/" + encodeURIComponent(id)));
}

export function fetchQuotationDeals(search: string, current: string | undefined, edit: boolean) {
  return unwrapResponse<{ id: string; name: string; client: string }[]>(
    client.get("/crm/quotations/deals", { params: { search, current, edit } })
  );
}
