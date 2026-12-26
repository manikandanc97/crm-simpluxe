import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const ALL_MODULES = [
  { name: "Dashboard", path: "/" },
  { name: "Leads", path: "/leads" },
  { name: "My Leads", path: "/my-leads" },
  { name: "Companies", path: "/companies" },
  { name: "Contacts", path: "/contacts" },
  { name: "Deals", path: "/deals" },
  { name: "Quotations", path: "/quotations" },
  { name: "New Quotation", path: "/quotations/new" },
  { name: "Invoices", path: "/invoices" },
  { name: "Projects", path: "/projects" },
  { name: "New Project", path: "/projects/new" },
  { name: "Tasks", path: "/tasks" },
  { name: "Calendar", path: "/calendar" },
  { name: "Reports", path: "/reports" },
  { name: "Notifications", path: "/notifications" },
  { name: "Settings", path: "/settings" },
];

test.describe("All CRM Modules: Smoke, Console/Network Hygiene, Responsive & WCAG A11Y", () => {
  test("TC-MOD-001: Every module loads cleanly at Desktop 1440x900 with zero crashes or 5xx errors", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const moduleMetrics: Array<Record<string, unknown>> = [];
    const failures: string[] = [];

    for (const mod of ALL_MODULES) {
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];
      const failedRequests: string[] = [];

      const onPageError = (err: Error) => pageErrors.push(err.message);
      const onConsole = (msg: { type: () => string; text: () => string }) => {
        if (msg.type() === "error") {
          consoleErrors.push(msg.text());
        }
      };
      const onResponse = (res: { status: () => number; url: () => string }) => {
        const status = res.status();
        const url = res.url();
        if (status >= 500 || (status === 404 && url.includes("/api/"))) {
          failedRequests.push(`${status} ${url}`);
        }
      };

      page.on("pageerror", onPageError);
      page.on("console", onConsole);
      page.on("response", onResponse);

      const started = Date.now();
      const response = await page.goto(mod.path, { waitUntil: "networkidle" });
      await page.waitForTimeout(500);
      const elapsedMs = Date.now() - started;

      const currentUrl = page.url();
      const info = await page.evaluate(() => {
        const bodyText = document.body.innerText.trim();
        const nav = performance.getEntriesByType(
          "navigation"
        )[0] as PerformanceNavigationTiming | undefined;
        return {
          bodyLen: bodyText.length,
          hasNextError: bodyText.includes("__next_error__"),
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          brokenImages: Array.from(document.querySelectorAll("img"))
            .filter((img) => !img.complete || img.naturalWidth === 0)
            .map((img) => img.src),
          ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
          loadMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
        };
      });

      page.off("pageerror", onPageError);
      page.off("console", onConsole);
      page.off("response", onResponse);

      const redirectedToLogin = currentUrl.includes("/login");
      const overflow = info.scrollWidth > info.clientWidth + 1;

      moduleMetrics.push({
        module: mod.name,
        path: mod.path,
        httpStatus: response?.status() ?? 0,
        redirectedToLogin,
        elapsedMs,
        ttfbMs: info.ttfbMs,
        loadMs: info.loadMs,
        bodyLen: info.bodyLen,
        overflowDesktop: overflow,
        scrollWidth: info.scrollWidth,
        clientWidth: info.clientWidth,
        brokenImages: info.brokenImages.length,
        pageErrors: pageErrors.length,
        consoleErrors: consoleErrors.length,
        failedRequests: failedRequests.length,
      });

      if (redirectedToLogin) {
        failures.push(`${mod.name} (${mod.path}): Unexpectedly redirected to /login`);
      }
      if ((response?.status() ?? 500) >= 400) {
        failures.push(`${mod.name} (${mod.path}): HTTP ${response?.status()}`);
      }
      if (info.hasNextError || info.bodyLen < 20) {
        failures.push(`${mod.name} (${mod.path}): Empty or error page (bodyLen=${info.bodyLen})`);
      }
      if (overflow) {
        failures.push(
          `${mod.name} (${mod.path}): Desktop horizontal overflow (${info.scrollWidth} > ${info.clientWidth})`
        );
      }
      if (pageErrors.length > 0) {
        failures.push(`${mod.name} (${mod.path}): pageerror -> ${pageErrors.join(" | ")}`);
      }
      if (consoleErrors.length > 0) {
        failures.push(`${mod.name} (${mod.path}): console.error -> ${consoleErrors.slice(0, 2).join(" | ")}`);
      }
      if (failedRequests.length > 0) {
        failures.push(`${mod.name} (${mod.path}): failed API -> ${failedRequests.join(" | ")}`);
      }
      if (info.brokenImages.length > 0) {
        failures.push(`${mod.name} (${mod.path}): broken images -> ${info.brokenImages.join(", ")}`);
      }
    }

    await test.info().attach("all-modules-desktop-metrics.json", {
      body: JSON.stringify(moduleMetrics, null, 2),
      contentType: "application/json",
    });

    expect(failures, `Desktop module audit failures:\n${failures.join("\n")}`).toHaveLength(0);
  });

  test("TC-MOD-002: Key modules responsive check at Mobile 390x844 (zero horizontal overflow)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const mobilePages = [
      "/",
      "/leads",
      "/companies",
      "/contacts",
      "/deals",
      "/quotations",
      "/invoices",
      "/projects",
      "/tasks",
      "/calendar",
      "/reports",
      "/notifications",
      "/settings",
    ];
    const results: Array<{ path: string; scrollWidth: number; clientWidth: number; overflow: boolean }> = [];
    const overflows: string[] = [];

    for (const p of mobilePages) {
      await page.goto(p, { waitUntil: "networkidle" });
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      const overflow = m.scrollWidth > m.clientWidth + 1;
      results.push({ path: p, ...m, overflow });
      if (overflow) {
        overflows.push(`${p}: scrollWidth=${m.scrollWidth} > clientWidth=${m.clientWidth}`);
      }
    }

    await test.info().attach("mobile-responsive-results.json", {
      body: JSON.stringify(results, null, 2),
      contentType: "application/json",
    });

    expect(overflows, `Mobile horizontal overflows:\n${overflows.join("\n")}`).toHaveLength(0);
  });

  test("TC-MOD-003: Authenticated WCAG 2.1 AA axe audit across core CRM modules", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const axePages = [
      { name: "Dashboard", path: "/" },
      { name: "Leads", path: "/leads" },
      { name: "Companies", path: "/companies" },
      { name: "Deals", path: "/deals" },
      { name: "Invoices", path: "/invoices" },
      { name: "Tasks", path: "/tasks" },
      { name: "Reports", path: "/reports" },
      { name: "Settings", path: "/settings" },
    ];

    const summary: Array<{
      module: string;
      path: string;
      totalViolations: number;
      critical: number;
      serious: number;
      moderate: number;
      minor: number;
      topRules: string[];
    }> = [];

    for (const target of axePages) {
      await page.goto(target.path, { waitUntil: "networkidle" });
      await page.waitForTimeout(400);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();

      const critical = results.violations.filter((v) => v.impact === "critical").length;
      const serious = results.violations.filter((v) => v.impact === "serious").length;
      const moderate = results.violations.filter((v) => v.impact === "moderate").length;
      const minor = results.violations.filter((v) => v.impact === "minor").length;

      summary.push({
        module: target.name,
        path: target.path,
        totalViolations: results.violations.length,
        critical,
        serious,
        moderate,
        minor,
        topRules: results.violations.map(
          (v) => `${v.id} (${v.impact}, ${v.nodes.length} nodes): ${v.help}`
        ),
      });
    }

    await test.info().attach("authenticated-axe-summary.json", {
      body: JSON.stringify(summary, null, 2),
      contentType: "application/json",
    });

    const criticalCount = summary.reduce((acc, s) => acc + s.critical, 0);
    const seriousCount = summary.reduce((acc, s) => acc + s.serious, 0);
    expect(
      criticalCount + seriousCount,
      `Found ${criticalCount} critical and ${seriousCount} serious WCAG violations across CRM modules`
    ).toBe(0);
  });
});
