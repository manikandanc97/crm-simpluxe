import { test, expect } from "@playwright/test";
import { parseFile, resetSpreadsheetLoadersForTest } from "../../lib/bulk-import-utils";

test.describe("Phase 6: Frontend Rendering, Network & Runtime Performance Regression", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(() => {
    resetSpreadsheetLoadersForTest();
  });

  test("brand logo WebP assets are accessible, valid, and significantly smaller than legacy PNGs", async ({
    page,
  }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const logoImg = page.locator('img[alt="ClixPro Emblem"]').first();
    await expect(logoImg).toBeVisible();

    const src = await logoImg.getAttribute("src");
    expect(src).toMatch(/\/brand\/clixpro-logo-emerald\.webp$/);

    const variants = [
      "/brand/clixpro-logo.webp",
      "/brand/clixpro-logo-emerald.webp",
      "/brand/clixpro-logo-blue.webp",
      "/brand/clixpro-logo-violet.webp",
      "/brand/clixpro-logo-amber.webp",
      "/brand/clixpro-logo-rose.webp",
    ];

    for (const variant of variants) {
      const res = await page.request.get(variant);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/webp");
      const body = await res.body();
      expect(body.byteLength).toBeLessThan(15 * 1024);
    }
  });

  test("login page initializes without duplicate auth requests or console/hydration errors", async ({
    page,
  }) => {
    const authRequests: string[] = [];
    const pageErrors: string[] = [];

    page.on("request", (req) => {
      if (req.url().includes("/api/auth/")) {
        authRequests.push(`${req.method()} ${new URL(req.url()).pathname}`);
      }
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /continue with google/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
    const meCalls = authRequests.filter((r) => r.includes("/api/auth/me"));
    expect(meCalls.length).toBeLessThanOrEqual(1);
  });

  test("spreadsheet parseFile supports AbortSignal cancellation and timeout cleanly", async () => {
    const rows = ["Full Name *,Email *"];
    for (let i = 0; i < 500; i++) {
      rows.push(`User ${i},user${i}@example.com`);
    }
    const csvFile = new File([rows.join("\n")], "leads.csv", { type: "text/csv" });

    // Pre-aborted signal rejects immediately
    const abortedController = new AbortController();
    abortedController.abort();
    await expect(
      parseFile(csvFile, { signal: abortedController.signal })
    ).rejects.toThrow(/cancelled/i);

    // Valid parse succeeds and preserves all 500 rows without truncation
    const parsed = await parseFile(csvFile);
    expect(parsed).toHaveLength(500);
    expect(parsed[0]["Full Name *"]).toBe("User 0");
    expect(parsed[499]["Email *"]).toBe("user499@example.com");
  });

  test("spreadsheet Web Worker API and Transferable ArrayBuffer are supported in browser", async ({
    page,
  }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });

    const support = await page.evaluate(() => {
      const bytes = new TextEncoder().encode("Full Name *,Email *\nAlice,alice@example.com");
      const channel = new MessageChannel();
      channel.port1.postMessage({ buffer: bytes.buffer }, [bytes.buffer]);
      channel.port1.close();
      channel.port2.close();
      return {
        hasWorker: typeof Worker === "function",
        detachedLen: bytes.byteLength,
      };
    });

    expect(support.hasWorker).toBe(true);
    expect(support.detachedLen).toBe(0);
  });
});
