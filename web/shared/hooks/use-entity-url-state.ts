"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";

export interface UseEntityUrlStateOptions {
  setIsCreateModalOpen?: (open: boolean) => void;
  onOpenCreate?: () => void;
}

export interface UseEntityUrlStateReturn {
  // Customize state
  isCustomizeOpen: boolean;
  setIsCustomizeOpen: React.Dispatch<React.SetStateAction<boolean>>;
  customizeDefaultSection: string | undefined;
  setCustomizeDefaultSection: React.Dispatch<React.SetStateAction<string | undefined>>;
  openCustomize: (section?: string) => void;
  closeCustomize: () => void;

  // New entity state & cleanup
  isNewEntityRequested: boolean;
  clearNewParam: () => void;

  // Raw search params
  searchParams: ReturnType<typeof useSearchParams>;
}

/**
 * Standardized URL query parameters synchronization hook for entities (invoices, tasks, etc):
 * - ?customize=true or ?customize=<sectionId>
 * - ?new=true (triggers create modal on mount, then cleans URL via history replacement)
 */
export function useEntityUrlState(options?: UseEntityUrlStateOptions): UseEntityUrlStateReturn {
  const searchParams = useSearchParams();

  const cust = searchParams.get("customize");
  const [prevCust, setPrevCust] = useState(cust);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(Boolean(cust));
  const [customizeDefaultSection, setCustomizeDefaultSection] = useState<string | undefined>(
    cust && cust !== "true" ? cust : undefined
  );

  // Synchronize state when customize URL parameter changes without cascading renders
  if (cust !== prevCust) {
    setPrevCust(cust);
    if (cust) {
      setIsCustomizeOpen(true);
      if (cust !== "true") {
        setCustomizeDefaultSection(cust);
      }
    }
  }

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

  const openCustomize = useCallback((section?: string) => {
    if (section) {
      setCustomizeDefaultSection(section);
    }
    setIsCustomizeOpen(true);
  }, []);

  const closeCustomize = useCallback(() => {
    setIsCustomizeOpen(false);
  }, []);

  return {
    isCustomizeOpen,
    setIsCustomizeOpen,
    customizeDefaultSection,
    setCustomizeDefaultSection,
    openCustomize,
    closeCustomize,
    isNewEntityRequested,
    clearNewParam,
    searchParams,
  };
}
