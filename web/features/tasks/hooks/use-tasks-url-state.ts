"use client";

import { useEntityUrlState, UseEntityUrlStateOptions } from "@/shared/hooks/use-entity-url-state";
import { useCallback } from "react";

export interface UseTasksUrlStateOptions extends UseEntityUrlStateOptions {
  setIsAddModalOpen?: (open: boolean) => void;
}

export function useTasksUrlState(options?: UseTasksUrlStateOptions) {
  // Map setIsAddModalOpen to setIsCreateModalOpen for the generic hook
  const mappedOptions = {
    ...options,
    setIsCreateModalOpen: options?.setIsAddModalOpen || options?.setIsCreateModalOpen
  };

  const state = useEntityUrlState(mappedOptions);
  
  const editTaskId = state.searchParams.get("edit");
  
  const clearEditParam = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("edit");
    window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
  }, []);
  
  return {
    ...state,
    isNewTaskRequested: state.isNewEntityRequested,
    editTaskId,
    clearEditParam,
  };
}
