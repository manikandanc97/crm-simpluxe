import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const A11Y_PAGES = [
  { name: "Login", path: "/login" },
  { name: "Account Deleted", path: "/account-deleted" },
  { name: "Verify Invalid Token", path: "/verify/nonexistent-qa-token-00000" },
];

test.describe("Accessibility (WCAG 2.1 AA) & Keyboard Navigation", () => {
  for (const target of A11Y_PAGES) {
    test(`TC-A11Y: ${target.name} (${target.path}) has no critical/serious axe violations`, async ({
      page,
    }) => {
      await page.goto(target.path, { waitUntil: "networkidle" });
      await page.waitForTimeout(400);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();

      const seriousOrCritical = results.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      );

      // Attach detailed violations JSON for QA report inspection
      if (results.violations.length > 0) {
        await test.info().attach(`axe-violations-${target.name}.json`, {
          body: JSON.stringify(results.violations, null, 2),
          contentType: "application/json",
        });
      }

      expect(
        seriousOrCritical,
        `Serious/critical a11y violations on ${target.path}: ${seriousOrCritical
          .map((v) => `${v.id} (${v.impact}): ${v.help} [${v.nodes.length} nodes]`)
          .join("; ")}`
      ).toHaveLength(0);
    });
  }

  test("TC-A11Y-KB-001: Login form supports full keyboard navigation", async ({
    page,
  }) => {
    await page.goto("/login", { waitUntil: "networkidle" });

    const emailInput = page.getByLabel(/^email$/i);
    await emailInput.focus();
    await expect(emailInput).toBeFocused();

    await page.keyboard.type("qa-test@example.com");
    await page.keyboard.press("Tab");
    const passwordInput = page.getByLabel(/^password$/i);
    await expect(passwordInput).toBeFocused();

    await page.keyboard.type("DummyPass123!");
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: /show password/i })
    ).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(page.getByRole("checkbox")).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: /^sign in$/i })
    ).toBeFocused();
  });
});
