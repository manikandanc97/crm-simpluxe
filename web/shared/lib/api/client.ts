import axios, { AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { createClient } from "@/lib/supabase/client";
import {
  getActiveTenantId,
  registerTenantContextListener,
  TENANT_ACCESS_ERROR_EVENT,
  TENANT_CONTEXT_CHANGED_EVENT,
} from "@/shared/lib/auth/tenant-context";
import { readLocalStorageWithFallback, STORAGE_KEYS } from "@/shared/lib/storage";

export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    const cleaned = process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '');
    return cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`;
  }

  return '/api';
}

export const API_URL = getApiBaseUrl();

const client = axios.create({
  baseURL: API_URL,
  timeout: 15000, // 15 seconds timeout
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

// ─── In-Memory Auth Session Cache ───────────────────────────────────────────
let cachedAccessToken: string | null = null;
let cachedSessionIdentity: string | null = null;
let sessionInitPromise: Promise<string | null> | null = null;
let isAuthListenerInitialized = false;
let authSessionEpoch = 0;

const inFlightGetRequests = new Map<string, Promise<unknown>>();
const activeRequestControllers = new Set<AbortController>();

export function invalidateTenantInFlightRequests(): void {
  authSessionEpoch += 1;
  inFlightGetRequests.clear();
  for (const controller of activeRequestControllers) {
    try {
      controller.abort();
    } catch {
      // Ignore abort errors
    }
  }
  activeRequestControllers.clear();
}

registerTenantContextListener(() => {
  invalidateTenantInFlightRequests();
});

function extractJwtSessionHint(token: string | null): string | null {
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as {
      sub?: unknown;
      session_id?: unknown;
      aal?: unknown;
    };
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    const sessionId =
      typeof payload.session_id === "string" ? payload.session_id : "";
    const aal = typeof payload.aal === "string" ? payload.aal : "";
    return `${payload.sub}|${sessionId}|${aal}`;
  } catch {
    return null;
  }
}

export function setCachedAccessToken(token: string | null): void {
  if (!token) {
    clearCachedAccessToken();
    return;
  }
  const nextIdentity = extractJwtSessionHint(token);
  const sessionBoundaryChanged =
    (cachedSessionIdentity !== null &&
      nextIdentity !== null &&
      cachedSessionIdentity !== nextIdentity) ||
    (cachedAccessToken !== null &&
      cachedAccessToken !== token &&
      (cachedSessionIdentity === null || nextIdentity === null));

  if (sessionBoundaryChanged) {
    invalidateTenantInFlightRequests();
  }
  cachedAccessToken = token;
  cachedSessionIdentity = nextIdentity;
}

export function clearCachedAccessToken(): void {
  const hadSession = cachedAccessToken !== null || cachedSessionIdentity !== null;
  cachedAccessToken = null;
  cachedSessionIdentity = null;
  if (hadSession) {
    invalidateTenantInFlightRequests();
  }
}

export function getCachedAccessToken(): string | null {
  return cachedAccessToken;
}

function extractTokenFromCookie(): string | null {
  if (typeof document === "undefined") return null;
  try {
    const cookies = document.cookie.split(";").map((c) => c.trim());
    let rawValue: string | null = null;

    // 1. Single-cookie format: sb-<ref>-auth-token=...
    const single = cookies.find((c) => /^sb-[^=]+-auth-token=/.test(c));
    if (single) {
      rawValue = decodeURIComponent(single.split("=").slice(1).join("="));
    } else {
      // 2. Chunked-cookie format: sb-<ref>-auth-token.0=..., .1=...
      const chunks = cookies
        .map((c) => {
          const m = c.match(/^sb-[^=]+-auth-token\.(\d+)=(.*)$/);
          return m ? { index: Number(m[1]), value: m[2] } : null;
        })
        .filter((x): x is { index: number; value: string } => x !== null)
        .sort((a, b) => a.index - b.index);

      if (chunks.length > 0) {
        rawValue = decodeURIComponent(chunks.map((c) => c.value).join(""));
      }
    }

    if (rawValue) {
      const cleaned = rawValue.startsWith("base64-") ? atob(rawValue.slice(7)) : rawValue;
      const parsed = JSON.parse(cleaned);
      if (parsed?.access_token && typeof parsed.access_token === "string") {
        return parsed.access_token;
      }
    }
  } catch {
    // Ignore cookie parse error
  }
  return null;
}

function ensureAuthListener(): void {
  if (typeof window === "undefined" || isAuthListenerInitialized) return;
  isAuthListenerInitialized = true;

  try {
    const supabase = createClient();
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        clearCachedAccessToken();
      } else if (session?.access_token) {
        setCachedAccessToken(session.access_token);
      } else {
        clearCachedAccessToken();
      }
    });
  } catch {
    // Supabase client initialization fallback
  }
}

// Subscribe to auth state changes immediately in browser context
if (typeof window !== "undefined") {
  ensureAuthListener();
  window.addEventListener(TENANT_CONTEXT_CHANGED_EVENT, () => {
    inFlightGetRequests.clear();
  });
}

/**
 * Retrieve the current access token:
 * 1. Synchronously from memory cache if already populated (0ms fast path).
 * 2. Synchronously from auth cookie if present during cold load.
 * 3. Asynchronously via a deduplicated single-flight Supabase getSession() promise if cache is cold.
 */
async function getOrFetchAccessToken(): Promise<string | null> {
  // 1. In-memory cache (0ms synchronous return)
  if (cachedAccessToken) {
    return cachedAccessToken;
  }

  // 2. Cookie extraction fallback for immediate cold start
  const cookieToken = extractTokenFromCookie();
  if (cookieToken) {
    setCachedAccessToken(cookieToken);
    ensureAuthListener();
    return cookieToken;
  }

  // 3. Concurrency single-flight: if an initialization is already in flight, await it
  if (sessionInitPromise) {
    return sessionInitPromise;
  }

  // 4. Cold-start fallback: query Supabase getSession() once with a timeout safety
  ensureAuthListener();
  const initEpoch = authSessionEpoch;
  sessionInitPromise = (async () => {
    try {
      const supabase = createClient();
      const sessionPromise = supabase.auth.getSession();
      const timeoutPromise = new Promise<{ data: { session: null } }>((resolve) =>
        setTimeout(() => resolve({ data: { session: null } }), 4000)
      );
      const {
        data: { session },
      } = await Promise.race([sessionPromise, timeoutPromise]);
      if (initEpoch === authSessionEpoch) {
        setCachedAccessToken(session?.access_token ?? null);
      }
      return cachedAccessToken;
    } catch {
      return null;
    } finally {
      sessionInitPromise = null;
    }
  })();

  return sessionInitPromise;
}

// Add a request interceptor to attach the token and validate API URL
client.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (typeof window !== "undefined") {
      const isLocalhost =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";

      // If running on a live deployed domain but API_URL still points to 127.0.0.1/localhost
      if (!isLocalhost && (config.baseURL?.includes("127.0.0.1") || config.baseURL?.includes("localhost"))) {
        console.error(
          "[Simpluxe CRM API] NEXT_PUBLIC_API_URL environment variable is missing in production. Frontend is attempting to connect to localhost API."
        );
      }

      const currency = readLocalStorageWithFallback(STORAGE_KEYS.currency, STORAGE_KEYS.legacyCurrency) || "INR";
      config.headers["X-Currency"] = currency;
      
      const isRemembered = readLocalStorageWithFallback(STORAGE_KEYS.rememberMe, STORAGE_KEYS.legacyRememberMe) === "1";
      config.headers["X-Remember-Me"] = isRemembered ? "true" : "false";

      const activeTenantId = getActiveTenantId();
      const requestUrl = String(config.url || "");
      const isPlatformEndpoint =
        requestUrl.startsWith("/super-admin") || requestUrl.startsWith("super-admin");
      const hasExplicitTenantHeader = Boolean(
        config.headers["X-Tenant-Id"] ?? config.headers["x-tenant-id"]
      );
      if (activeTenantId && !isPlatformEndpoint && !hasExplicitTenantHeader) {
        config.headers["X-Tenant-Id"] = activeTenantId;
      }

      const isAuthBootstrapEndpoint =
        requestUrl === "/auth/login" ||
        requestUrl.startsWith("/auth/login?") ||
        requestUrl === "/auth/callback" ||
        requestUrl.startsWith("/auth/callback?");

      if (!isAuthBootstrapEndpoint) {
        const requestConfigWithMeta = config as InternalAxiosRequestConfig & {
          _requestEpoch?: number;
          _abortController?: AbortController;
        };
        requestConfigWithMeta._requestEpoch = authSessionEpoch;
        if (!config.signal) {
          const controller = new AbortController();
          requestConfigWithMeta._abortController = controller;
          config.signal = controller.signal;
          activeRequestControllers.add(controller);
        }

        try {
          const token = await getOrFetchAccessToken();
          if (token) {
            config.headers["Authorization"] = `Bearer ${token}`;
          }
        } catch {
          // Continue request even if session retrieval failed
        }
      }

      // Allow browser and Axios to set correct multipart/form-data header with boundary
      if (config.data instanceof FormData && config.headers) {
        if ("delete" in config.headers && typeof config.headers.delete === "function") {
          config.headers.delete("Content-Type");
          config.headers.delete("content-type");
        } else {
          const rawHeaders = config.headers as Record<string, unknown>;
          delete rawHeaders["Content-Type"];
          delete rawHeaders["content-type"];
        }
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

client.interceptors.response.use(
  (response) => {
    const reqConfig = response.config as InternalAxiosRequestConfig & {
      _requestEpoch?: number;
      _abortController?: AbortController;
    };
    if (reqConfig?._abortController) {
      activeRequestControllers.delete(reqConfig._abortController);
    }
    if (
      typeof reqConfig?._requestEpoch === "number" &&
      reqConfig._requestEpoch !== authSessionEpoch
    ) {
      return Promise.reject(
        new Error("Application context or session changed while request was in flight")
      );
    }
    return response;
  },
  async (error) => {
    const reqConfig = error?.config as
      | (InternalAxiosRequestConfig & {
          _requestEpoch?: number;
          _abortController?: AbortController;
        })
      | undefined;
    if (reqConfig?._abortController) {
      activeRequestControllers.delete(reqConfig._abortController);
      if (
        reqConfig._abortController.signal.aborted &&
        typeof reqConfig._requestEpoch === "number" &&
        reqConfig._requestEpoch !== authSessionEpoch
      ) {
        return Promise.reject(
          new Error("Session changed while request was in flight")
        );
      }
    }
    if (typeof window !== "undefined") {
      if (error?.response?.status === 403) {
        const errorData = error.response?.data;
        const isAal2Required =
          errorData?.code === "AAL2_REQUIRED" ||
          String(errorData?.message || "").includes("AAL2") ||
          String(errorData?.message || "").includes("MFA verification required");

        if (isAal2Required) {
          window.dispatchEvent(
            new CustomEvent("simpluxe:aal2-required", {
              detail: {
                message: errorData?.message || "MFA verification required (AAL2)",
                route: window.location.pathname,
              },
            })
          );
        } else {
          const msg = String(errorData?.message || "");
          const code = String(errorData?.code || "");
          const isTenantContextError =
            code === "OWN_COMPANY_NOT_CONFIGURED" ||
            code === "OWN_COMPANY_SUSPENDED" ||
            msg.includes("Target organization is suspended") ||
            msg.includes("own-company CRM workspace") ||
            msg.includes("specify a target tenant") ||
            msg.includes("Invalid or unauthorized tenant") ||
            msg.includes("Access to requested tenant is denied");
          if (isTenantContextError) {
            window.dispatchEvent(
              new CustomEvent(TENANT_ACCESS_ERROR_EVENT, {
                detail: { message: msg, code, route: window.location.pathname },
              })
            );
          }
        }
      } else if (error?.response?.status === 401) {
        const rawReqHeaders = (reqConfig?.headers ?? {}) as Record<string, unknown>;
        const skipExpiryRedirect = Boolean(
          rawReqHeaders["X-Skip-Auth-Redirect"] ??
            rawReqHeaders["x-skip-auth-redirect"]
        );
        const msg = String(error.response?.data?.message || "");
        const isSessionExpiry =
          !skipExpiryRedirect &&
          (msg.includes("expired") ||
            msg.includes("revoked") ||
            msg.includes("inactivity") ||
            msg.includes("duration reached"));

        const pathname = window.location.pathname;
        const isAuthPage =
          pathname === "/login" ||
          pathname === "/register" ||
          pathname === "/forgot-password" ||
          pathname === "/reset-password";

        if (isSessionExpiry && !isAuthPage) {
          clearCachedAccessToken();
          try {
            const supabase = createClient();
            await supabase.auth.signOut();
          } catch {}
          if (!sessionStorage.getItem(STORAGE_KEYS.sessionRedirected)) {
            sessionStorage.setItem(STORAGE_KEYS.sessionRedirected, "true");
            setTimeout(() => {
              sessionStorage.removeItem(STORAGE_KEYS.sessionRedirected);
            }, 3000);
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Non-React Axios interceptor redirecting on expired session
            window.location.href = `/login?reason=session_expired`;
          }
        }
      }
    }
    return Promise.reject(error);
  }
);

// In-flight GET request deduplication:
// If multiple components or hooks trigger a GET request to the exact same URL + params concurrently,
// share the existing in-flight Promise and clear it immediately upon completion.
const originalGet = client.get.bind(client);

client.get = function <T = unknown, R = AxiosResponse<T>, D = unknown>(
  url: string,
  config?: AxiosRequestConfig<D>
): Promise<R> {
  if (typeof window === "undefined" || config?.signal) {
    return originalGet<T, R, D>(url, config) as Promise<R>;
  }

  const requestEpoch = authSessionEpoch;
  const currency = readLocalStorageWithFallback(STORAGE_KEYS.currency, STORAGE_KEYS.legacyCurrency) || "INR";
  const rawHeaders = (config?.headers ?? {}) as Record<string, unknown>;
  const isPlatformEndpoint =
    url.startsWith("/super-admin") || url.startsWith("super-admin");
  const activeTenantId = !isPlatformEndpoint ? getActiveTenantId() : null;
  const explicitTenantHeader = rawHeaders["X-Tenant-Id"] ?? rawHeaders["x-tenant-id"];
  const tenantHint = String(explicitTenantHeader ?? activeTenantId ?? "");
  const effectiveConfig =
    activeTenantId && !explicitTenantHeader
      ? {
          ...config,
          headers: {
            ...rawHeaders,
            "X-Tenant-Id": activeTenantId,
          },
        }
      : config;
  const paramKey = config?.params ? JSON.stringify(config.params) : "";
  const dedupeKey = `GET:${requestEpoch}:${url}:${currency}:${tenantHint}:${paramKey}`;

  if (inFlightGetRequests.has(dedupeKey)) {
    return inFlightGetRequests.get(dedupeKey) as Promise<R>;
  }

  const fetchPromise = (originalGet<T, R, D>(url, effectiveConfig as AxiosRequestConfig<D>) as Promise<R>).then(
    (response) => {
      if (requestEpoch !== authSessionEpoch) {
        return Promise.reject(
          new Error("Session changed while request was in flight")
        );
      }
      return response;
    }
  );
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const fallbackTimeout = new Promise<R>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("Axios request deduplication timeout")), 25000);
  });

  const promise = Promise.race([fetchPromise, fallbackTimeout]).finally(() => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    if (inFlightGetRequests.get(dedupeKey) === promise) {
      inFlightGetRequests.delete(dedupeKey);
    }
  });

  inFlightGetRequests.set(dedupeKey, promise);
  return promise;
};

export default client;
