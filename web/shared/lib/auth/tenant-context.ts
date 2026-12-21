import { readSessionStorageWithFallback } from "@/shared/lib/storage";

export interface ActiveTenantContext {
  id: string;
  name: string;
}

export interface OwnCompanyWorkspaceInfo {
  tenantId: string;
  companyName: string;
  companyLogo?: string | null;
  brandPrimaryColor?: string | null;
  status: string;
  role: string;
  isOrgOwner: boolean;
  permissions: string[];
}

const ACTIVE_TENANT_STORAGE_KEY = "simpluxe_active_tenant";
const LEGACY_ACTIVE_TENANT_STORAGE_KEY = "clixpro_active_tenant";

export const TENANT_CONTEXT_CHANGED_EVENT = "simpluxe:tenant-context-changed";
export const TENANT_ACCESS_ERROR_EVENT = "simpluxe:tenant-access-error";

type TenantContextListener = (context: ActiveTenantContext | null) => void;
const contextListeners = new Set<TenantContextListener>();

export function registerTenantContextListener(listener: TenantContextListener): () => void {
  contextListeners.add(listener);
  return () => {
    contextListeners.delete(listener);
  };
}

function notifyContextListeners(context: ActiveTenantContext | null): void {
  for (const listener of contextListeners) {
    try {
      listener(context);
    } catch {
      // Ignore listener errors
    }
  }
}

export function getActiveTenantContext(): ActiveTenantContext | null {
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") {
    return null;
  }
  try {
    const raw = readSessionStorageWithFallback(
      ACTIVE_TENANT_STORAGE_KEY,
      LEGACY_ACTIVE_TENANT_STORAGE_KEY
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveTenantContext>;
    if (
      typeof parsed?.id === "string" &&
      parsed.id.trim().length > 0 &&
      typeof parsed?.name === "string"
    ) {
      return { id: parsed.id.trim(), name: parsed.name };
    }
    return null;
  } catch {
    return null;
  }
}

export function getActiveTenantId(): string | null {
  return getActiveTenantContext()?.id ?? null;
}

export function setActiveTenantContext(context: ActiveTenantContext): void {
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") {
    return;
  }
  const normalized: ActiveTenantContext = {
    id: context.id.trim(),
    name: context.name,
  };
  sessionStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, JSON.stringify(normalized));
  notifyContextListeners(normalized);
  window.dispatchEvent(
    new CustomEvent(TENANT_CONTEXT_CHANGED_EVENT, { detail: normalized })
  );
}

export function clearActiveTenantContext(): void {
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") {
    return;
  }
  sessionStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
  sessionStorage.removeItem(LEGACY_ACTIVE_TENANT_STORAGE_KEY);
  notifyContextListeners(null);
  window.dispatchEvent(
    new CustomEvent(TENANT_CONTEXT_CHANGED_EVENT, { detail: null })
  );
}
