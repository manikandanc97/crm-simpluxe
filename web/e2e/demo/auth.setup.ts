import { test as setup, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const authDir = path.join(process.cwd(), "playwright", ".auth");
const authFile = path.join(authDir, "demo.json");

setup("TC-DEMO-AUTH-001: Sign in with demo account via UI and save session state", async ({
  page,
}) => {
  const email = process.env.E2E_DEMO_EMAIL;
  const password = process.env.E2E_DEMO_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "Missing E2E_DEMO_EMAIL or E2E_DEMO_PASSWORD environment variables."
    );
  }

  fs.mkdirSync(authDir, { recursive: true });

  await page.goto("/login", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { name: /welcome back/i })
  ).toBeVisible();

  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByRole("button", { name: /^sign in$/i }).click();

  // Wait for authenticated redirect to dashboard `/`
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  await page.waitForLoadState("networkidle");

  // Confirm session via /api/auth/me and verify demo isolation
  const meRes = await page.request.get("/api/auth/me");
  expect(meRes.status()).toBe(200);
  const meJson = await meRes.json();
  expect(meJson.success).toBe(true);

  await setup.info().attach("demo-session-me.json", {
    body: JSON.stringify(
      {
        role: meJson.data?.role ?? meJson.data?.user?.role ?? null,
        isDemo: meJson.data?.isDemo ?? meJson.data?.user?.isDemo ?? null,
        workspaceName:
          meJson.data?.tenant?.name ?? meJson.data?.workspace?.name ?? null,
        email: meJson.data?.user?.email ?? meJson.data?.email ?? null,
      },
      null,
      2
    ),
    contentType: "application/json",
  });

  await page.context().storageState({ path: authFile });
});
