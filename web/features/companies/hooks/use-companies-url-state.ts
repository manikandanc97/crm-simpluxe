"use client";

import { useSearchParams, usePathname } from "next/navigation";
import { useCallback } from "react";

export interface UseCompaniesUrlStateReturn {
  newParam: string | null;
  clearNewParam: () => void;
  searchParams: ReturnType<typeof useSearchParams>;
}

export function useCompaniesUrlState(): UseCompaniesUrlStateReturn {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Read 'new' param
  const newParam = searchParams.get("new");

  const clearNewParam = useCallback(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.delete("new");
      const queryString = params.toString();
      const newUrl = queryString ? `${pathname}?${queryString}` : pathname;
      window.history.replaceState({}, "", newUrl);
    }
  }, [pathname]);

  return {
    newParam,
    clearNewParam,
    searchParams,
  };
}
