"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  DEFAULT_STAGES,
  PIPELINE_SETTINGS_UPDATED_EVENT,
  normalizeStages,
  type Stage,
} from "../constants/deal-settings.constants";

function readStagesFromStorage(tenantId: string): Stage[] {
  if (typeof window === "undefined") return DEFAULT_STAGES;
  const storageKey = `simpluxe_deal_settings_${tenantId}`;
  const legacyStorageKey = `Simpluxe CRM_deal_settings_${tenantId}`;
  try {
    const raw =
      localStorage.getItem(storageKey) ?? localStorage.getItem(legacyStorageKey);
    if (!raw) return DEFAULT_STAGES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.stages) && parsed.stages.length > 0) {
      return normalizeStages(parsed.stages as Stage[]);
    }
  } catch {
    // Fallback to defaults on storage/parse issues
  }
  return DEFAULT_STAGES;
}

export function dispatchPipelineSettingsUpdated(tenantId: string, stages: Stage[]) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(PIPELINE_SETTINGS_UPDATED_EVENT, {
      detail: { tenantId, stages },
    })
  );
}

/**
 * Provides the active tenant's customized pipeline stages (order, names, colors, SLA)
 * and reacts immediately to updates from DealContextualSettings or other tabs.
 */
export function usePipelineSettings() {
  const { user } = useAuth();
  const tenantId =
    user?.tenantId ||
    (user as { activeTenantId?: string } | null)?.activeTenantId ||
    "default";

  const [stages, setStages] = useState<Stage[]>(() =>
    readStagesFromStorage(tenantId)
  );
  const [prevTenantId, setPrevTenantId] = useState(tenantId);

  // Sync whenever tenant changes without cascading effect renders
  if (tenantId !== prevTenantId) {
    setPrevTenantId(tenantId);
    setStages(readStagesFromStorage(tenantId));
  }

  // Listen for live updates from DealContextualSettings or other tabs
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ tenantId?: string; stages?: Stage[] }>)
        .detail;
      if (!detail || (detail.tenantId && detail.tenantId !== tenantId)) return;
      if (Array.isArray(detail.stages) && detail.stages.length > 0) {
        setStages(normalizeStages(detail.stages));
      } else {
        setStages(readStagesFromStorage(tenantId));
      }
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (
        event.key === `simpluxe_deal_settings_${tenantId}` ||
        event.key === `Simpluxe CRM_deal_settings_${tenantId}`
      ) {
        setStages(readStagesFromStorage(tenantId));
      }
    };

    window.addEventListener(PIPELINE_SETTINGS_UPDATED_EVENT, handleCustomEvent);
    window.addEventListener("storage", handleStorageEvent);
    return () => {
      window.removeEventListener(PIPELINE_SETTINGS_UPDATED_EVENT, handleCustomEvent);
      window.removeEventListener("storage", handleStorageEvent);
    };
  }, [tenantId]);

  const reloadStages = useCallback(() => {
    setStages(readStagesFromStorage(tenantId));
  }, [tenantId]);

  return {
    stages,
    tenantId,
    reloadStages,
  };
}
