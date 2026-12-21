import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import client, {
  setCachedAccessToken,
  clearCachedAccessToken,
} from "../../shared/lib/api/client";
import {
  clearActiveTenantContext,
  getActiveTenantContext,
  getActiveTenantId,
  setActiveTenantContext,
  TENANT_ACCESS_ERROR_EVENT,
  TENANT_CONTEXT_CHANGED_EVENT,
} from "../../shared/lib/auth/tenant-context";
import {
  returnToSuperAdmin,
  switchToOwnCompanyCrm,
} from "../../shared/lib/auth/super-admin-switch";
import { useCRMStore } from "../../shared/store/useCRMStore";

function makeSyntheticJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.synthetic-sig`;
}

function installMockBrowserStorage() {
  const localStore = new Map<string, string>();
  const sessionStore = new Map<string, string>();
  const dispatchedEvents: Array<{ type: string; detail: unknown }> = [];

  const origWindow = (globalThis as Record<string, unknown>).window;
  const origLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const origSessionStorage = (globalThis as Record<string, unknown>).sessionStorage;
  const origCustomEvent = (globalThis as Record<string, unknown>).CustomEvent;

  (globalThis as Record<string, unknown>).CustomEvent = class MockCustomEvent {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };

  (globalThis as Record<string, unknown>).window = {
    location: { hostname: "localhost", pathname: "/dashboard", href: "http://localhost:3000/dashboard" },
    dispatchEvent: (ev: { type: string; detail?: unknown }) => {
      dispatchedEvents.push({ type: ev.type, detail: ev.detail });
      return true;
    },
    addEventListener: () => {},
  };
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => localStore.get(k) ?? null,
    setItem: (k: string, v: string) => localStore.set(k, v),
    removeItem: (k: string) => localStore.delete(k),
  };
  (globalThis as Record<string, unknown>).sessionStorage = {
    getItem: (k: string) => sessionStore.get(k) ?? null,
    setItem: (k: string, v: string) => sessionStore.set(k, v),
    removeItem: (k: string) => sessionStore.delete(k),
  };

  return {
    dispatchedEvents,
    restore: () => {
      if (origWindow === undefined) delete (globalThis as Record<string, unknown>).window;
      else (globalThis as Record<string, unknown>).window = origWindow;
      if (origLocalStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
      else (globalThis as Record<string, unknown>).localStorage = origLocalStorage;
      if (origSessionStorage === undefined) delete (globalThis as Record<string, unknown>).sessionStorage;
      else (globalThis as Record<string, unknown>).sessionStorage = origSessionStorage;
      if (origCustomEvent === undefined) delete (globalThis as Record<string, unknown>).CustomEvent;
      else (globalThis as Record<string, unknown>).CustomEvent = origCustomEvent;
    },
  };
}

test.describe("Super Admin Own-Company CRM Switching & Isolation", () => {
  test.beforeEach(() => {
    clearCachedAccessToken();
  });

  test("TenantSwitchDialog customer organization selector has been removed", () => {
    const dialogPath = path.resolve(
      __dirname,
      "../../features/auth/components/TenantSwitchDialog.tsx"
    );
    expect(fs.existsSync(dialogPath)).toBe(false);
  });

  test("switches directly to authorized own-company CRM and returns to Super Admin without organization picker", () => {
    const env = installMockBrowserStorage();
    try {
      const navigated: string[] = [];
      let cancelled = 0;
      let cleared = 0;
      const mockQueryClient = {
        cancelQueries: async () => {
          cancelled += 1;
        },
        clear: () => {
          cleared += 1;
        },
      } as unknown as Parameters<typeof switchToOwnCompanyCrm>[0]["queryClient"];

      useCRMStore.setState({ leads: [{ id: "stale-lead-1" } as never] });

      const result = switchToOwnCompanyCrm({
        ownCompanyWorkspace: {
          tenantId: "tenant-own-co",
          companyName: "ClixPro Own Co",
          status: "ACTIVE",
          role: "ADMIN",
          isOrgOwner: true,
          permissions: ["Leads", "Deals"],
        },
        queryClient: mockQueryClient,
        navigate: (href) => navigated.push(href),
      });

      expect(result).toEqual({
        ok: true,
        tenantId: "tenant-own-co",
        companyName: "ClixPro Own Co",
      });
      expect(getActiveTenantContext()).toEqual({
        id: "tenant-own-co",
        name: "ClixPro Own Co",
      });
      expect(navigated).toEqual(["/dashboard"]);
      expect(cancelled).toBe(1);
      expect(cleared).toBe(1);
      expect(useCRMStore.getState().leads).toEqual([]);

      returnToSuperAdmin({
        queryClient: mockQueryClient,
        navigate: (href) => navigated.push(href),
      });

      expect(getActiveTenantContext()).toBeNull();
      expect(navigated).toEqual(["/dashboard", "/super-admin"]);
      expect(cancelled).toBe(2);
      expect(cleared).toBe(2);
    } finally {
      env.restore();
    }
  });

  test("returns setup-required or suspended error without falling back to another organization", () => {
    const env = installMockBrowserStorage();
    try {
      const navigated: string[] = [];
      const mockQueryClient = {
        cancelQueries: async () => {},
        clear: () => {},
      } as unknown as Parameters<typeof switchToOwnCompanyCrm>[0]["queryClient"];

      const missingRes = switchToOwnCompanyCrm({
        ownCompanyWorkspace: null,
        queryClient: mockQueryClient,
        navigate: (href) => navigated.push(href),
      });
      expect(missingRes.ok).toBe(false);
      if (!missingRes.ok) {
        expect(missingRes.reason).toBe("NOT_CONFIGURED");
      }
      expect(getActiveTenantId()).toBeNull();
      expect(navigated).toEqual([]);

      const suspendedRes = switchToOwnCompanyCrm({
        ownCompanyWorkspace: {
          tenantId: "tenant-own-co",
          companyName: "ClixPro Own Co",
          status: "SUSPENDED",
          role: "ADMIN",
          isOrgOwner: true,
          permissions: [],
        },
        queryClient: mockQueryClient,
        navigate: (href) => navigated.push(href),
      });
      expect(suspendedRes.ok).toBe(false);
      if (!suspendedRes.ok) {
        expect(suspendedRes.reason).toBe("SUSPENDED");
      }
      expect(getActiveTenantId()).toBeNull();
      expect(navigated).toEqual([]);
    } finally {
      env.restore();
    }
  });

  test("attaches X-Tenant-Id to tenant CRM API calls but not /super-admin platform calls", async () => {
    const env = installMockBrowserStorage();
    const origAdapter = client.defaults.adapter;

    try {
      setCachedAccessToken(makeSyntheticJwt({ sub: "sa-1", session_id: "sess-1", aal: "aal2" }));
      setActiveTenantContext({ id: "tenant-own-co", name: "ClixPro Own Co" });

      const seenHeaders: Array<{ url: string; tenantId: unknown }> = [];
      client.defaults.adapter = async (config) => {
        const headers = config.headers as Record<string, unknown>;
        seenHeaders.push({
          url: String(config.url),
          tenantId: headers?.["X-Tenant-Id"] ?? headers?.["x-tenant-id"] ?? null,
        });
        return {
          data: { ok: true },
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        };
      };

      await client.get("/crm/leads");
      await client.get("/super-admin/organizations");

      expect(seenHeaders).toEqual([
        { url: "/crm/leads", tenantId: "tenant-own-co" },
        { url: "/super-admin/organizations", tenantId: null },
      ]);

      clearActiveTenantContext();
      await client.get("/crm/deals");
      expect(seenHeaders[2]).toEqual({ url: "/crm/deals", tenantId: null });
    } finally {
      client.defaults.adapter = origAdapter;
      env.restore();
    }
  });

  test("rejects stale in-flight responses when mode or tenant context switches concurrently", async () => {
    const env = installMockBrowserStorage();
    const origAdapter = client.defaults.adapter;

    try {
      setCachedAccessToken(makeSyntheticJwt({ sub: "sa-1", session_id: "sess-1", aal: "aal2" }));

      let resolveSlow!: (val: unknown) => void;
      const slowGate = new Promise((res) => {
        resolveSlow = res;
      });

      let callCount = 0;
      client.defaults.adapter = async (config) => {
        callCount += 1;
        const headers = config.headers as Record<string, unknown>;
        if (callCount === 1) {
          await slowGate;
        }
        return {
          data: { tenantId: headers?.["X-Tenant-Id"] ?? null },
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        };
      };

      setActiveTenantContext({ id: "tenant-own-co", name: "Own Co" });
      const p1 = client.get("/workspace");

      // Switch back to platform mode before p1 resolves
      clearActiveTenantContext();
      const p2 = client.get("/super-admin/overview");

      // Release slow in-flight response from previous context
      resolveSlow(undefined);

      await expect(p1).rejects.toThrow(/Session changed while request was in flight/i);
      const r2 = await p2;
      expect(r2.data).toEqual({ tenantId: null });
    } finally {
      client.defaults.adapter = origAdapter;
      env.restore();
    }
  });

  test("dispatches TENANT_ACCESS_ERROR_EVENT when backend rejects suspended or unconfigured own-company workspace", async () => {
    const env = installMockBrowserStorage();
    const origAdapter = client.defaults.adapter;

    try {
      setCachedAccessToken(makeSyntheticJwt({ sub: "sa-1", session_id: "sess-1", aal: "aal2" }));
      setActiveTenantContext({ id: "tenant-own-co", name: "Own Co" });

      client.defaults.adapter = async (config) => {
        const err = new Error("Forbidden") as Error & {
          response?: unknown;
          config?: unknown;
        };
        err.config = config;
        err.response = {
          status: 403,
          data: {
            code: "OWN_COMPANY_SUSPENDED",
            message:
              "Your own-company CRM workspace is currently suspended. Reactivate it in Organizations or contact platform support.",
          },
        };
        throw err;
      };

      await expect(client.get("/workspace")).rejects.toThrow(/Forbidden/);
      expect(
        env.dispatchedEvents.some((e) => e.type === TENANT_ACCESS_ERROR_EVENT)
      ).toBe(true);
      expect(
        env.dispatchedEvents.some((e) => e.type === TENANT_CONTEXT_CHANGED_EVENT)
      ).toBe(true);
    } finally {
      client.defaults.adapter = origAdapter;
      env.restore();
    }
  });

  test("distinguishes profile loading, profile error, and stale profile from missing membership", () => {
    const env = installMockBrowserStorage();
    try {
      const navigated: string[] = [];
      const mockQueryClient = {
        cancelQueries: async () => {},
        clear: () => {},
      } as unknown as Parameters<typeof switchToOwnCompanyCrm>[0]["queryClient"];

      const loadingRes = switchToOwnCompanyCrm({
        ownCompanyWorkspace: undefined,
        isLoading: true,
        isSuperAdmin: true,
        queryClient: mockQueryClient,
        navigate: (href) => navigated.push(href),
      });
      expect(loadingRes.ok).toBe(false);
      if (!loadingRes.ok) {
        expect(loadingRes.reason).toBe("LOADING");
        expect(loadingRes.title).not.toContain("Setup Required");
      }

      const errorRes = switchToOwnCompanyCrm({
        ownCompanyWorkspace: undefined,
        profileError: "Network timeout",
        isSuperAdmin: true,
        queryClient: mockQueryClient,
        navigate: (href) => navigated.push(href),
      });
      expect(errorRes.ok).toBe(false);
      if (!errorRes.ok) {
        expect(errorRes.reason).toBe("PROFILE_ERROR");
        expect(errorRes.title).not.toContain("Setup Required");
      }

      const staleRes = switchToOwnCompanyCrm({
        ownCompanyWorkspace: undefined,
        isSuperAdmin: true,
        queryClient: mockQueryClient,
        navigate: (href) => navigated.push(href),
      });
      expect(staleRes.ok).toBe(false);
      if (!staleRes.ok) {
        expect(staleRes.reason).toBe("STALE_PROFILE");
        expect(staleRes.title).not.toContain("Setup Required");
      }

      expect(navigated).toEqual([]);
      expect(getActiveTenantId()).toBeNull();

      // Simulate profile refresh returning authoritative ownCompanyWorkspace metadata
      const recoveredRes = switchToOwnCompanyCrm({
        ownCompanyWorkspace: {
          tenantId: "own-co-after-refresh",
          companyName: "ClixPro Own Co",
          status: "ACTIVE",
          role: "ADMIN",
          isOrgOwner: true,
          permissions: ["*"],
        },
        isSuperAdmin: true,
        queryClient: mockQueryClient,
        navigate: (href) => navigated.push(href),
      });
      expect(recoveredRes).toEqual({
        ok: true,
        tenantId: "own-co-after-refresh",
        companyName: "ClixPro Own Co",
      });
      expect(navigated).toEqual(["/dashboard"]);
      expect(getActiveTenantId()).toBe("own-co-after-refresh");
    } finally {
      env.restore();
    }
  });

  test("SuperAdminSidebar and ProtectedRoute auto-refresh stale profile before blocking", () => {
    const sidebarPath = path.join(
      process.cwd(),
      "app",
      "(super-admin)",
      "components",
      "super-admin-sidebar.tsx"
    );
    const protectedRoutePath = path.join(
      process.cwd(),
      "features",
      "auth",
      "components",
      "protected-route.tsx"
    );
    const sidebarSrc = fs.readFileSync(sidebarPath, "utf8");
    const protectedSrc = fs.readFileSync(protectedRoutePath, "utf8");

    expect(sidebarSrc).toContain('result.reason === "STALE_PROFILE"');
    expect(sidebarSrc).toContain("await refreshUser()");
    expect(protectedSrc).toContain("attemptedStaleRefreshRef");
    expect(protectedSrc).toContain("staleRefreshDone");
  });
});
