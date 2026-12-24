import axios from "axios";
import type { ApiResponseType } from "@/shared/types/api";

/**
 * Unwraps a standard CRM API envelope and rethrows backend validation/message
 * errors as standard `Error` instances.
 */
export async function unwrapResponse<T>(
  request: Promise<{ data: ApiResponseType<T> }>
): Promise<T> {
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
        if (typeof msg === "object" && msg !== null) {
          throw new Error(
            (msg as { message?: string }).message || JSON.stringify(msg)
          );
        }
      }
    }
    throw error;
  }
}
