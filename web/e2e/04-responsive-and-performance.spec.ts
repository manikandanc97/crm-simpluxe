import { test, expect } from "@playwright/test";

const VIEWPORTS = [
  { name: "Desktop-1440", width: 1440, height: 900 },
  { name: "Tablet-768", width: 768, height: 1024 },
  { name: "Mobile-390", width: 390, height: 844 },
];

const PAGES = [
  { name: "login", path: "/login" },
  { name: "account-deleted", path: "/account-deleted" },
  { name: "verify-invalid", path: "/verify/nonexistent-qa-token-00000" },
];

test.describe("Responsive Layout, Console Hygiene & Web Performance", () => {
  for (const vp of VIEWPORTS) {
    test(`TC-RSP-${vp.name}: No horizontal overflow or uncaught errors across public pages`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const target of PAGES) {
        const pageErrors: string[] = [];
        const consoleErrors: string[] = [];

        const onPageError = (err: Error) => pageErrors.push(err.message);
        const onConsole = (msg: { type: () => string; text: () => string }) => {
          if (msg.type() === "error") {
            const text = msg.text();
            // Expected 404 fetch log on intentionally invalid verify token
            if (
              target.name === "verify-invalid" &&
              text.includes("404 (Not Found)")
            ) {
              return;
            }
            consoleErrors.push(text);
          }
        };

        page.on("pageerror", onPageError);
        page.on("console", onConsole);

        await page.goto(target.path, { waitUntil: "networkidle" });

        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          brokenImages: Array.from(document.querySelectorAll("img"))
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.src),
        }));

        page.off("pageerror", onPageError);
        page.off("console", onConsole);

        expect(
          metrics.scrollWidth,
          `Horizontal overflow on ${target.path} at ${vp.name}: scrollWidth=${metrics.scrollWidth}, clientWidth=${metrics.clientWidth}`
        ).toBeLessThanOrEqual(metrics.clientWidth + 1);

        expect(
          metrics.brokenImages,
          `Broken images on ${target.path}: ${metrics.brokenImages.join(", ")}`
        ).toHaveLength(0);

        expect(
          pageErrors,
          `Uncaught page errors on ${target.path}: ${pageErrors.join(" | ")}`
        ).toHaveLength(0);

        expect(
          consoleErrors,
          `Console errors on ${target.path} at ${vp.name}: ${consoleErrors.join(" | ")}`
        ).toHaveLength(0);
      }
    });
  }

  test("TC-PERF-001: Login page performance timing baseline", async ({
    page,
  }) => {
    await page.goto("/login", { waitUntil: "load" });
    const timing = await page.evaluate(() => {
      const nav = performance.getEntriesByType(
        "navigation"
      )[0] as PerformanceNavigationTiming | undefined;
      const fcp = performance
        .getEntriesByType("paint")
        .find((e) => e.name === "first-contentful-paint");
      return {
        ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
        domContentLoadedMs: nav
          ? Math.round(nav.domContentLoadedEventEnd - nav.startTime)
          : null,
        loadMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
        fcpMs: fcp ? Math.round(fcp.startTime) : null,
      };
    });

    await test.info().attach("login-performance-timing.json", {
      body: JSON.stringify(timing, null, 2),
      contentType: "application/json",
    });

    expect(timing.ttfbMs).not.toBeNull();
    expect(timing.domContentLoadedMs).not.toBeNull();
    expect(timing.loadMs!).toBeLessThan(15_000);
  });
});
