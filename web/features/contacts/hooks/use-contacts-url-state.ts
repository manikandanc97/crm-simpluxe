"use client";

import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useCallback } from "react";

export type ContactTypeFilter = "ALL" | "lead" | "customer" | "companies" | "inactive";

/**
 * Normalizes a raw string query param into a valid ContactTypeFilter.
 */
function normalizeType(raw: string | null): ContactTypeFilter {
  if (!raw) return "ALL";
  const lower = raw.toLowerCase().trim();
  if (lower === "lead") return "lead";
  if (lower === "customer") return "customer";
  if (lower === "companies" || lower === "company") return "companies";
  if (lower === "inactive") return "inactive";
  return "ALL";
}

export function useContactsUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Read 'type' first, then 'tab', then fallback to legacy 'status'
  const rawType = searchParams.get("type") || searchParams.get("tab");
  const rawStatus = searchParams.get("status");
  const typeFilter: ContactTypeFilter = rawType
    ? normalizeType(rawType)
    : rawStatus
    ? normalizeType(rawStatus)
    : "ALL";

  const newParam = searchParams.get("new") === "true";

  const setTypeFilter = useCallback(
    (newType: ContactTypeFilter) => {
      // Avoid redundant navigation if it already matches
      if (newType === typeFilter) return;

      const params = new URLSearchParams(searchParams.toString());

      // Clean up legacy status/tab parameters if present to avoid conflicts
      params.delete("status");
      params.delete("tab");

      if (newType === "ALL") {
        params.delete("type");
      } else {
        params.set("type", newType);
      }

      const queryString = params.toString();
      const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;
      router.push(targetUrl, { scroll: false });
    },
    [router, pathname, searchParams, typeFilter]
  );

  return {
    typeFilter,
    setTypeFilter,
    newParam,
    searchParams,
  };
}
