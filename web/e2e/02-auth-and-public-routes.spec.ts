import { test, expect } from "@playwright/test";

const PROTECTED_ROUTES = [
  "/",
  "/leads",
  "/my-leads",
  "/companies",
  "/contacts",
  "/deals",
  "/quotations",
  "/quotations/new",
  "/invoices",
  "/projects",
  "/projects/new",
  "/tasks",
  "/calendar",
  "/reports",
  "/notifications",
  "/settings",
];

const LEGACY_AUTH_ROUTES = [
  "/register",
  "/forgot-password",
  "/reset-password",
];

test.describe("Auth Redirects, Public Pages & Login Form UX", () => {
  test("TC-AUTH-001: All protected dashboard routes redirect unauthenticated users to /login", async ({
    page,
  }) => {
    for (const route of PROTECTED_ROUTES) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(
        page,
        `Expected ${route} to redirect unauthenticated user to /login`
      ).toHaveURL(/\/login$/);
      await expect(
        page.getByRole("heading", { name: /welcome back/i })
      ).toBeVisible();
    }
  });

  test("TC-AUTH-002: Legacy auth routes redirect cleanly to /login", async ({
    page,
  }) => {
    for (const route of LEGACY_AUTH_ROUTES) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/login$/);
      await expect(
        page.getByRole("heading", { name: /welcome back/i })
      ).toBeVisible();
    }
  });

  test("TC-AUTH-003: Login page renders core controls and accessible attributes", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/login", { waitUntil: "networkidle" });

    await expect(
      page.getByRole("heading", { name: /welcome back/i })
    ).toBeVisible();
    await expect(page.getByLabel(/^email$/i)).toBeVisible();
    await expect(page.getByLabel(/^password$/i)).toBeVisible();
    await expect(page.getByLabel(/keep me signed in/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /^sign in$/i })).toBeVisible();
    await expect(page.getByTestId("google-login-btn")).toBeVisible();
    await expect(page.getByTestId("google-login-btn")).toContainText(
      /continue with google/i
    );

    expect(errors, `Uncaught page errors: ${errors.join(" | ")}`).toHaveLength(
      0
    );
  });

  test("TC-AUTH-004: Login client-side validation for empty submit and invalid email format", async ({
    page,
  }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });

    // Empty submission
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page.getByRole("alert").first()).toContainText(
      /please enter your email and password/i
    );

    // Invalid email format
    await page.getByLabel(/^email$/i).fill("not-an-email");
    await page.getByLabel(/^password$/i).fill("SomePass123!");
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page.getByRole("alert").first()).toContainText(
      /please enter a valid email address/i
    );
  });

  test("TC-AUTH-005: Password visibility toggle updates input type and aria-pressed", async ({
    page,
  }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });

    const passwordInput = page.getByLabel(/^password$/i);
    await passwordInput.fill("SecretPass123!");
    await expect(passwordInput).toHaveAttribute("type", "password");

    const showBtn = page.getByRole("button", { name: /show password/i });
    await expect(showBtn).toHaveAttribute("aria-pressed", "false");
    await showBtn.click();

    await expect(passwordInput).toHaveAttribute("type", "text");
    const hideBtn = page.getByRole("button", { name: /hide password/i });
    await expect(hideBtn).toHaveAttribute("aria-pressed", "true");
    await hideBtn.click();

    await expect(passwordInput).toHaveAttribute("type", "password");
  });

  test("TC-AUTH-006: OAuth error query param surfaces alert and cleans URL", async ({
    page,
  }) => {
    await page.goto("/login?error=Authentication%20cancelled", {
      waitUntil: "networkidle",
    });

    await expect(page.getByRole("alert").first()).toContainText(
      /authentication cancelled/i
    );
    await expect(page.getByRole("button", { name: /try again/i })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("TC-AUTH-007: session_expired reason surfaces helpful message", async ({
    page,
  }) => {
    await page.goto("/login?reason=session_expired", {
      waitUntil: "networkidle",
    });

    await expect(page.getByRole("alert").first()).toContainText(
      /your session has expired/i
    );
  });

  test("TC-PUB-001: Public /unauthorized page renders clearly with link back to dashboard", async ({
    page,
  }) => {
    await page.goto("/unauthorized", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /access restricted/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /back to dashboard/i })
    ).toBeVisible();
  });

  test("TC-PUB-002: Public /account-deleted page renders cleanly and clears storage", async ({
    page,
  }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.setItem("has_session", "true");
      localStorage.setItem("simpluxe_token", "stale-token");
      sessionStorage.setItem("temp_key", "temp_value");
    });

    await page.goto("/account-deleted", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: /account deleted/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /back to login/i })
    ).toBeVisible();

    const remaining = await page.evaluate(() => ({
      hasSession: localStorage.getItem("has_session"),
      token: localStorage.getItem("simpluxe_token"),
      sessionLen: sessionStorage.length,
    }));
    expect(remaining.hasSession).toBeNull();
    expect(remaining.token).toBeNull();
    expect(remaining.sessionLen).toBe(0);
  });

  test("TC-PUB-003: Public /verify/[invalid-token] displays invalid verification state", async ({
    page,
  }) => {
    await page.goto("/verify/nonexistent-qa-token-00000", {
      waitUntil: "networkidle",
    });

    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(20);
    expect(bodyText.toLowerCase()).toMatch(
      /invalid|not found|could not verify|unverified|unable/
    );
  });

  test("TC-PUB-004: Unknown route returns 404 or redirects gracefully without crash", async ({
    page,
  }) => {
    const res = await page.goto("/this-route-definitely-does-not-exist-qa", {
      waitUntil: "domcontentloaded",
    });
    const status = res?.status() ?? 0;
    // Note: proxy.ts redirects unauthenticated unknown routes to /login (307 -> 200)
    // OR Next.js returns 404. Either must be clean with zero server errors.
    expect(status).toBeLessThan(500);
    expect(await page.locator("body").innerText()).not.toContain(
      "__next_error__"
    );
  });
});
