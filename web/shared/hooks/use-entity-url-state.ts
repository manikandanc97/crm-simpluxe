"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";

export interface UseEntityUrlStateOptions {
  setIsCreateModalOpen?: (open: boolean) => void;
  onOpenCreate?: () => void;
}

export interface UseEntityUrlStateReturn {
  // New entity state & cleanup
  isNewEntityRequested: boolean;
  clearNewParam: () => void;

  // Raw search params
  searchParams: ReturnType<typeof useSearchParams>;
}

/**
 * Standardized URL query parameters synchronization hook for entities (invoices, tasks, etc):
 * - ?new=true (triggers create modal on mount, then cleans URL via history replacement)
 */
export function useEntityUrlState(options?: UseEntityUrlStateOptions): UseEntityUrlStateReturn {
  const searchParams = useSearchParams();

  const [isNewEntityRequested, setIsNewEntityRequested] = useState(false);
  const newHandledRef = useRef(false);

  // Clean-history helper for ?new=true using imperative history replacement
  const clearNewParam = useCallback(() => {
    if (typeof window === "undefined") return;
    const newUrl = window.location.pathname;
    window.history.replaceState({}, "", newUrl);
  }, []);

  // Sync ?new=true param on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "true" && !newHandledRef.current) {
      newHandledRef.current = true;
      setIsNewEntityRequested(true);
      if (options?.setIsCreateModalOpen) {
        options.setIsCreateModalOpen(true);
      }
      if (options?.onOpenCreate) {
        options.onOpenCreate();
      }
      clearNewParam();
    }
  }, [options, clearNewParam]);

  return {
    isNewEntityRequested,
    clearNewParam,
    searchParams,
  };
}
