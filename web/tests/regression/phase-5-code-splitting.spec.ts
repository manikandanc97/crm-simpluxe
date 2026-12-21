import { test, expect } from "@playwright/test";

test.describe("Phase 5: Code Splitting & Bundle Optimization Regression", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("login page renders cleanly without SettingsProvider, hydration warnings, or chunk errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /continue with google/i })).toBeVisible();

    const keepSignedIn = page.locator("#remember");
    await expect(keepSignedIn).toBeVisible();
    await keepSignedIn.click();

    const hydrationErrors = consoleErrors.filter(
      (e) => /hydrat/i.test(e) || /did not match/i.test(e) || /ChunkLoadError/i.test(e)
    );
    expect(hydrationErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("public auth routes render cleanly without client or hydration errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    for (const route of ["/register", "/unauthorized", "/account-deleted"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("body")).toBeVisible();
    }

    const hydrationErrors = consoleErrors.filter(
      (e) => /hydrat/i.test(e) || /did not match/i.test(e) || /ChunkLoadError/i.test(e)
    );
    expect(hydrationErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("protected CRM and Super Admin routes preserve auth guard redirects in isolated mode", async ({
    page,
  }) => {
    for (const protectedPath of [
      "/dashboard",
      "/super-admin/billing",
      "/super-admin/analytics",
      "/super-admin/modules",
    ]) {
      await page.goto(protectedPath, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
