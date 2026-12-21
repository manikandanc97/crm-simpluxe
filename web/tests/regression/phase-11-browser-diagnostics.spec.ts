import { test, expect } from "@playwright/test";

test.describe("Phase 11: Browser Runtime & Hydration Diagnostics (Isolated)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const route of ["/login", "/register", "/unauthorized"]) {
    test(`${route} renders with zero console errors, hydration warnings, pageerrors, or failed requests`, async ({
      page,
    }) => {
      const consoleErrors: string[] = [];
      const hydrationWarnings: string[] = [];
      const pageErrors: string[] = [];
      const failedRequests: string[] = [];

      page.on("console", (msg) => {
        const text = msg.text();
        if (msg.type() === "error") {
          consoleErrors.push(text);
        }
        if (/hydration|did not match|text content does not match/i.test(text)) {
          hydrationWarnings.push(text);
        }
      });

      page.on("pageerror", (err) => {
        pageErrors.push(err.message);
      });

      page.on("requestfailed", (req) => {
        failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || "failed"})`);
      });

      page.on("response", (res) => {
        if (res.status() >= 400) {
          failedRequests.push(`${res.request().method()} ${res.url()} -> ${res.status()}`);
        }
      });

      await page.goto(route, { waitUntil: "networkidle" });
      await page.waitForTimeout(300);

      expect(consoleErrors, `Console errors on ${route}`).toEqual([]);
      expect(hydrationWarnings, `Hydration warnings on ${route}`).toEqual([]);
      expect(pageErrors, `Page errors on ${route}`).toEqual([]);
      expect(failedRequests, `Failed network requests on ${route}`).toEqual([]);
    });
  }
});
