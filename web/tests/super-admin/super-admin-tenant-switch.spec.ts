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

  const mockLocalStorage = {
    getItem: (k: string) => localStore.get(k) ?? null,
    setItem: (k: string, v: string) => localStore.set(k, v),
    removeItem: (k: string) => localStore.delete(k),
  };
  const mockSessionStorage = {
    getItem: (k: string) => sessionStore.get(k) ?? null,
    setItem: (k: string, v: string) => sessionStore.set(k, v),
    removeItem: (k: string) => sessionStore.delete(k),
  };

  (globalThis as Record<string, unknown>).window = {
    location: { hostname: "localhost", pathname: "/dashboard", href: "http://localhost:3000/dashboard" },
    localStorage: mockLocalStorage,
    sessionStorage: mockSessionStorage,
    dispatchEvent: (ev: { type: string; detail?: unknown }) => {
      dispatchedEvents.push({ type: ev.type, detail: ev.detail });
      return true;
    },
    addEventListener: () => {},
  };
  (globalThis as Record<string, unknown>).localStorage = mockLocalStorage;
  (globalThis as Record<string, unknown>).sessionStorage = mockSessionStorage;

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

  test("active tenant context stores, notifies, and clears cleanly without obsolete switch module", () => {
    const env = installMockBrowserStorage();
    try {
      const legacySwitchPath = path.resolve(
        __dirname,
        "../../shared/lib/auth/super-admin-switch.ts"
      );
      expect(fs.existsSync(legacySwitchPath)).toBe(false);

      setActiveTenantContext({
        id: "  tenant-own-co  ",
        name: "ClixPro Own Co",
      });

      expect(getActiveTenantContext()).toEqual({
        id: "tenant-own-co",
        name: "ClixPro Own Co",
      });
      expect(getActiveTenantId()).toBe("tenant-own-co");
      expect(env.dispatchedEvents).toContainEqual({
        type: TENANT_CONTEXT_CHANGED_EVENT,
        detail: { id: "tenant-own-co", name: "ClixPro Own Co" },
      });

      clearActiveTenantContext();

      expect(getActiveTenantContext()).toBeNull();
      expect(getActiveTenantId()).toBeNull();
      expect(env.dispatchedEvents).toContainEqual({
        type: TENANT_CONTEXT_CHANGED_EVENT,
        detail: null,
      });
    } finally {
      env.restore();
    }
  });

  test("ProtectedRoute enforces missing, suspended, and stale own-company workspace guards without fallback", () => {
    const protectedRoutePath = path.join(
      process.cwd(),
      "features",
      "auth",
      "components",
      "protected-route.tsx"
    );
    const protectedSrc = fs.readFileSync(protectedRoutePath, "utf8");

    expect(protectedSrc).toContain("Own-Company CRM Setup Required");
    expect(protectedSrc).toContain("Own-Company Workspace Access Denied");
    expect(protectedSrc).toContain('ownCompany.status === "SUSPENDED" || tenantError');
    expect(protectedSrc).toContain("TENANT_ACCESS_ERROR_EVENT");
    expect(protectedSrc).toContain("clearActiveTenantContext()");
    expect(protectedSrc).toContain("setActiveTenantContext({");
    expect(protectedSrc).toContain("activeTenant?.id !== ownCompany.tenantId");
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

  test("ProtectedRoute auto-refreshes stale profile before blocking", () => {
    const protectedRoutePath = path.join(
      process.cwd(),
      "features",
      "auth",
      "components",
      "protected-route.tsx"
    );
    const protectedSrc = fs.readFileSync(protectedRoutePath, "utf8");

    expect(protectedSrc).toContain("isStaleProfile");
    expect(protectedSrc).toContain("user.ownCompanyWorkspace === undefined");
    expect(protectedSrc).toContain("attemptedStaleRefreshRef");
    expect(protectedSrc).toContain("staleRefreshDone");
    expect(protectedSrc).toContain("Workspace Profile Refresh Required");
    expect(protectedSrc).toContain("refreshUser()");
  });
});
