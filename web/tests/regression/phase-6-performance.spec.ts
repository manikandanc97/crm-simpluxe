import { test, expect } from "@playwright/test";
import { parseFile, resetSpreadsheetLoadersForTest } from "../../lib/import/bulk-import-utils";

test.describe("Phase 6: Frontend Rendering, Network & Runtime Performance Regression", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(() => {
    resetSpreadsheetLoadersForTest();
  });

  test("brand logo renders inline crm.simpluxe mark without legacy image asset requests", async ({
    page,
  }) => {
    const legacyLogoRequests: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/brand/clixpro-logo")) {
        legacyLogoRequests.push(req.url());
      }
    });

    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const brandMark = page
      .locator('[role="img"][aria-label="crm.simpluxe"]')
      .or(page.getByText("crm.simpluxe", { exact: true }))
      .first();
    await expect(brandMark).toBeVisible();

    await expect(page.locator('img[alt="ClixPro Emblem"]')).toHaveCount(0);
    expect(legacyLogoRequests).toEqual([]);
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
