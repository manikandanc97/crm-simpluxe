import { test, expect } from "@playwright/test";
import client, {
  setCachedAccessToken,
  clearCachedAccessToken,
  getCachedAccessToken,
} from "../../shared/lib/api/client";

function makeSyntheticJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.synthetic-sig`;
}

function installMockWindowEnv() {
  const store = new Map<string, string>();
  const origWindow = (globalThis as Record<string, unknown>).window;
  const origLocalStorage = (globalThis as Record<string, unknown>).localStorage;

  (globalThis as Record<string, unknown>).window = {
    location: { hostname: "localhost", pathname: "/dashboard", href: "http://localhost:3000/dashboard" },
    dispatchEvent: () => true,
    addEventListener: () => {},
  };
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };

  return () => {
    if (origWindow === undefined) delete (globalThis as Record<string, unknown>).window;
    else (globalThis as Record<string, unknown>).window = origWindow;
    if (origLocalStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
    else (globalThis as Record<string, unknown>).localStorage = origLocalStorage;
  };
}

test.describe("Phase 10: Client Session-Epoch & Deduplication Isolation", () => {
  test.beforeEach(() => {
    clearCachedAccessToken();
  });

  test("preserves in-flight GET across normal token refresh (same sub, session_id, aal)", async () => {
    const restoreEnv = installMockWindowEnv();
    const origAdapter = client.defaults.adapter;

    try {
      const token1 = makeSyntheticJwt({ sub: "user-1", session_id: "sess-1", aal: "aal1", exp: 9999999999 });
      const token2 = makeSyntheticJwt({ sub: "user-1", session_id: "sess-1", aal: "aal1", exp: 9999999999 });
      setCachedAccessToken(token1);

      let resolveAdapter!: (val: unknown) => void;
      let adapterCalls = 0;
      client.defaults.adapter = async (config) => {
        adapterCalls++;
        return new Promise((resolve) => {
          resolveAdapter = () =>
            resolve({
              data: { ok: true },
              status: 200,
              statusText: "OK",
              headers: {},
              config,
            });
        });
      };

      const p1 = client.get("/crm/leads");
      const p2 = client.get("/crm/leads");

      // Wait a tick for interceptor to enter adapter
      await new Promise((r) => setTimeout(r, 15));
      expect(adapterCalls).toBe(1);

      // Normal token refresh: same sub, same session_id, same aal
      setCachedAccessToken(token2);
      expect(getCachedAccessToken()).toBe(token2);

      resolveAdapter(true);
      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1.data).toEqual({ ok: true });
      expect(r2.data).toEqual({ ok: true });
    } finally {
      client.defaults.adapter = origAdapter;
      restoreEnv();
    }
  });

  test("rejects stale in-flight GET on same-user replacement session (session_id change)", async () => {
    const restoreEnv = installMockWindowEnv();
    const origAdapter = client.defaults.adapter;

    try {
      const tokenA = makeSyntheticJwt({ sub: "user-1", session_id: "sess-old", aal: "aal1" });
      const tokenB = makeSyntheticJwt({ sub: "user-1", session_id: "sess-new", aal: "aal1" });
      setCachedAccessToken(tokenA);

      let resolveAdapter!: () => void;
      client.defaults.adapter = async (config) =>
        new Promise((resolve) => {
          resolveAdapter = () =>
            resolve({ data: { stale: true }, status: 200, statusText: "OK", headers: {}, config });
        });

      const inflight = client.get("/crm/leads");
      await new Promise((r) => setTimeout(r, 15));

      // Replacement session with same sub but different session_id
      setCachedAccessToken(tokenB);
      resolveAdapter();

      await expect(inflight).rejects.toThrow(/Session changed while request was in flight/i);
    } finally {
      client.defaults.adapter = origAdapter;
      restoreEnv();
    }
  });

  test("rejects stale in-flight GET on MFA/AAL2 step-up (aal change) and account switch (sub change)", async () => {
    const restoreEnv = installMockWindowEnv();
    const origAdapter = client.defaults.adapter;

    try {
      for (const [nextPayload] of [
        [{ sub: "user-1", session_id: "sess-1", aal: "aal2" }],
        [{ sub: "user-2", session_id: "sess-2", aal: "aal1" }],
      ]) {
        clearCachedAccessToken();
        setCachedAccessToken(makeSyntheticJwt({ sub: "user-1", session_id: "sess-1", aal: "aal1" }));

        let resolveAdapter!: () => void;
        client.defaults.adapter = async (config) =>
          new Promise((resolve) => {
            resolveAdapter = () =>
              resolve({ data: { stale: true }, status: 200, statusText: "OK", headers: {}, config });
          });

        const inflight = client.get("/crm/invoices");
        await new Promise((r) => setTimeout(r, 15));

        setCachedAccessToken(makeSyntheticJwt(nextPayload));
        resolveAdapter();

        await expect(inflight).rejects.toThrow(/Session changed while request was in flight/i);
      }
    } finally {
      client.defaults.adapter = origAdapter;
      restoreEnv();
    }
  });

  test("does not deduplicate GET requests across different X-Tenant-Id headers", async () => {
    const restoreEnv = installMockWindowEnv();
    const origAdapter = client.defaults.adapter;

    try {
      setCachedAccessToken(makeSyntheticJwt({ sub: "user-1", session_id: "sess-1", aal: "aal1" }));
      let adapterCalls = 0;
      client.defaults.adapter = async (config) => {
        adapterCalls++;
        return {
          data: { tenant: config.headers?.["X-Tenant-Id"] },
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        };
      };

      const [r1, r2] = await Promise.all([
        client.get("/crm/customers", { headers: { "X-Tenant-Id": "tenant-a" } }),
        client.get("/crm/customers", { headers: { "X-Tenant-Id": "tenant-b" } }),
      ]);

      expect(adapterCalls).toBe(2);
      expect(r1.data).toEqual({ tenant: "tenant-a" });
      expect(r2.data).toEqual({ tenant: "tenant-b" });
    } finally {
      client.defaults.adapter = origAdapter;
      restoreEnv();
    }
  });

  test("rejects stale in-flight GET on logout (clearCachedAccessToken)", async () => {
    const restoreEnv = installMockWindowEnv();
    const origAdapter = client.defaults.adapter;

    try {
      setCachedAccessToken(makeSyntheticJwt({ sub: "user-1", session_id: "sess-1", aal: "aal1" }));

      let resolveAdapter!: () => void;
      client.defaults.adapter = async (config) =>
        new Promise((resolve) => {
          resolveAdapter = () =>
            resolve({ data: { stale: true }, status: 200, statusText: "OK", headers: {}, config });
        });

      const inflight = client.get("/crm/deals");
      await new Promise((r) => setTimeout(r, 15));

      clearCachedAccessToken();
      resolveAdapter();

      await expect(inflight).rejects.toThrow(/Session changed while request was in flight/i);
    } finally {
      client.defaults.adapter = origAdapter;
      restoreEnv();
    }
  });
});
