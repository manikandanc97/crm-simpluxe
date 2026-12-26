import { test, expect } from "@playwright/test";

test.describe("Interactive UI Workflows & Navigation", () => {
  test("TC-UI-001: Dashboard renders workspace content and no error boundary", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(100);
    expect(bodyText.toLowerCase()).not.toContain("something went wrong");
    expect(bodyText.toLowerCase()).not.toContain("application error");
  });

  test("TC-UI-002: Sidebar navigation transitions cleanly across CRM modules", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    const navRoutes = [
      { label: /leads/i, url: /\/leads/ },
      { label: /companies/i, url: /\/companies/ },
      { label: /deals/i, url: /\/deals/ },
      { label: /tasks/i, url: /\/tasks/ },
      { label: /reports/i, url: /\/reports/ },
      { label: /settings/i, url: /\/settings/ },
    ];

    for (const item of navRoutes) {
      const link = page.getByRole("link", { name: item.label }).first();
      if ((await link.count()) > 0 && (await link.isVisible())) {
        await link.click();
        await expect(page).toHaveURL(item.url);
        await page.waitForLoadState("networkidle");
      }
    }
  });

  test("TC-UI-003: Leads page search input filters results without crash", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/leads", { waitUntil: "networkidle" });

    const searchBox = page
      .getByPlaceholder(/search/i)
      .first();
    if ((await searchBox.count()) > 0 && (await searchBox.isVisible())) {
      await searchBox.fill("ZZZ_NO_MATCH_QA_PROBE");
      await page.waitForTimeout(800);
      const body = await page.locator("body").innerText();
      expect(body.toLowerCase()).not.toContain("something went wrong");
      await searchBox.fill("");
    }
  });

  test("TC-UI-004: Settings page interactive tabs render without error", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings", { waitUntil: "networkidle" });

    const tabs = page.getByRole("tab");
    const count = await tabs.count();
    for (let i = 0; i < Math.min(count, 6); i++) {
      const tab = tabs.nth(i);
      if (await tab.isVisible()) {
        await tab.click();
        await page.waitForTimeout(300);
        const text = await page.locator("body").innerText();
        expect(text.toLowerCase()).not.toContain("something went wrong");
      }
    }
  });
});
