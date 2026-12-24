import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

const supabaseUser = {
  id: "ac6d82fa-4ecc-4b66-955c-85c315c73872",
  email: "skeleton-test@example.test",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
};

const authServer = createServer((request, response) => {
  response.setHeader("Content-Type", "application/json");
  if (request.method === "GET" && request.url === "/auth/v1/user") {
    response.end(JSON.stringify(supabaseUser));
  } else {
    response.writeHead(404).end("{}");
  }
});

function sessionCookie() {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const header = encode({ alg: "HS256", typ: "JWT" });
  const claims = encode({ sub: supabaseUser.id, aud: supabaseUser.aud, role: supabaseUser.role, exp: expiresAt, aal: "aal1" });
  return "base64-" + encode({
    access_token: `${header}.${claims}.synthetic`,
    refresh_token: "synthetic",
    expires_at: expiresAt,
    user: supabaseUser,
  });
}

test.beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    authServer.once("error", reject).listen(54321, "127.0.0.1", resolve);
  });
});

test.afterAll(async () => {
  if (!authServer.listening) return;
  await new Promise<void>((resolve) => {
    authServer.close(() => resolve());
    authServer.closeAllConnections();
  });
});

test.beforeEach(async ({ page, context, baseURL }) => {
  if (process.env.NEXT_PUBLIC_SIMPLUXE_APP_ENV !== "test" || baseURL !== "http://localhost:3100") {
    throw new Error("Run skeleton tests with the isolated regression config.");
  }
  await context.addCookies([{ name: "sb-127-auth-token", value: sessionCookie(), url: baseURL }]);
  await page.route("**/api/**", async (route) => {
    const { pathname, hostname } = new URL(route.request().url());
    if (hostname !== "localhost" && hostname !== "127.0.0.1") return route.abort();
    const data = pathname === "/api/auth/me"
      ? { user: { ...supabaseUser, name: "Skeleton Test", role: "ADMIN", status: "ACTIVE", tenantId: "synthetic-workspace", companyName: "Test workspace" } }
      : pathname === "/api/crm/notifications" ? { notifications: [], unreadCount: 0 } : {};
    await route.fulfill({ json: { success: true, data } });
  });
});

test("client navigation keeps the shell and contact controls during delayed requests", async ({ page }, testInfo) => {
  await page.route("**/api/crm/calendar?**", (route) => route.fulfill({ json: { success: true, data: [] } }));
  await page.goto("/calendar");
  await expect(page.getByText("No calendar events yet", { exact: true })).toBeVisible();
  const shell = await page.getByRole("banner").elementHandle();
  let release!: () => void;
  const responseGate = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\/api\/crm\/(leads|customers)(?:\?|$)/, async (route) => {
    await responseGate;
    const key = new URL(route.request().url()).pathname.endsWith("/leads") ? "leads" : "customers";
    await route.fulfill({ json: { success: true, data: { [key]: [], pagination: { total: 0 } } } });
  });
  const navigation = page.getByRole("complementary");
  try {
    await navigation.getByRole("link", { name: "Contacts" }).click();
    await expect(page.getByRole("heading", { name: "Contacts", exact: true })).toBeVisible();
    await expect(page.getByPlaceholder("Search contacts...")).toBeVisible();
    await expect(page.locator('tbody[aria-busy="true"]')).toBeVisible();
    expect(await shell?.evaluate((node) => node.isConnected)).toBe(true);
    await expect(page.getByText("No contacts yet", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("contacts-loading.png"), animations: "disabled" });
  } finally {
    release();
  }
  await expect(page.getByText("No contacts yet", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("contacts-empty.png"), animations: "disabled" });
});

test("report period controls stay visible during a cold request", async ({ page }, testInfo) => {
  let release!: () => void;
  const responseGate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/crm/reports**", async (route) => {
    await responseGate;
    await route.fulfill({ json: { success: true, data: { stats: [{ title: "Total Leads", value: "3" }] } } });
  });
  try {
    await page.goto("/reports");
    await expect(page.getByRole("status").filter({ hasText: "Loading reports" })).toBeAttached();
    await expect(page.getByRole("button", { name: "This Month" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Export" })).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath("reports-loading.png"), animations: "disabled" });
  } finally {
    release();
  }
  await expect(page.getByRole("button", { name: "Export" })).toBeEnabled();
  await expect(page.getByText("Loading reports", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("reports-loaded.png"), animations: "disabled" });
});

test("notification controls stay visible until an empty feed is confirmed", async ({ page }, testInfo) => {
  let release!: () => void;
  const responseGate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/crm/notifications", async (route) => {
    await responseGate;
    await route.fulfill({ json: { success: true, data: { notifications: [], unreadCount: 0 } } });
  });
  try {
    await page.goto("/notifications");
    await expect(page.getByRole("status").filter({ hasText: "Loading notifications" })).toBeAttached();
    await expect(page.getByPlaceholder("Search notifications by keywords...")).toBeVisible();
    await expect(page.getByText("All caught up", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("notifications-loading.png"), animations: "disabled" });
  } finally {
    release();
  }
  await expect(page.getByText("All caught up", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("notifications-empty.png"), animations: "disabled" });
});

test("dashboard streams its widget layout before the workspace data arrives", async ({ page }, testInfo) => {
  let release!: () => void;
  const responseGate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/crm/dashboard?**", async (route) => {
    await responseGate;
    await route.fulfill({ json: { success: true, data: { hasWorkspaceData: false } } });
  });
  try {
    await page.goto("/");
    await expect(page.getByRole("status").filter({ hasText: "Loading dashboard" })).toBeAttached();
    await expect(page.getByRole("navigation").getByRole("link", { name: "Dashboard" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("dashboard-loading.png"), animations: "disabled" });
  } finally {
    release();
  }
  await expect(page.getByRole("heading", { name: /Welcome to Simpluxe CRM/ })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("dashboard-empty.png"), animations: "disabled" });
});

test("project edit recovers from a failed request without flashing an empty form", async ({ page }, testInfo) => {
  let succeed = false;
  let release!: () => void;
  const responseGate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/crm/projects/project-fixture", async (route) => {
    if (!succeed) return route.fulfill({ status: 404, json: { success: false, message: "Unavailable" } });
    await responseGate;
    await route.fulfill({
      json: { success: true, data: {
        id: "project-fixture", name: "Fixture project", status: "IN_PROGRESS",
        taxBasis: "EXCLUSIVE_OF_TAX", currency: "INR", contractValue: "1000",
        canViewFinancials: true,
      } },
    });
  });
  await page.goto("/projects/project-fixture/edit");
  await expect(page.getByRole("heading", { name: "Project Not Found" })).toBeVisible();
  succeed = true;
  try {
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Loading project form" })).toBeAttached();
    await expect(page.getByRole("button", { name: "Save Changes" })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("project-edit-loading.png"), animations: "disabled" });
  } finally {
    release();
  }
  await expect(page.getByRole("heading", { name: "Edit Project: Fixture project" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save Changes" })).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath("project-edit-loaded.png"), animations: "disabled" });
});

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test.describe(viewport.name, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height }, reducedMotion: "reduce" });

    test("dashboard keeps the calendar controls visible while events load", async ({ page }) => {
      let releaseDashboard!: () => void;
      let releaseMeetings!: () => void;
      const dashboardGate = new Promise<void>((resolve) => { releaseDashboard = resolve; });
      const meetingsGate = new Promise<void>((resolve) => { releaseMeetings = resolve; });

      await page.route("**/api/crm/dashboard?**", async (route) => {
        await dashboardGate;
        await route.fulfill({ json: { success: true, data: { hasWorkspaceData: true } } });
      });
      await page.route("**/api/crm/meetings", async (route) => {
        await meetingsGate;
        await route.fulfill({ json: { success: true, data: { meetings: [] } } });
      });

      try {
        await page.goto("/");
        const loading = page.getByRole("status").filter({ hasText: "Loading dashboard" });
        await expect(loading).toBeAttached();
        const main = page.getByRole("main");
        expect(await main.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
        const revenueChart = main.locator('[data-slot="dashboard-revenue-chart"]');
        const chartHeight = viewport.width >= 640 ? 350 : 300;
        await expect(revenueChart).toHaveCSS("height", `${chartHeight}px`);

        releaseDashboard();
        await expect(loading).toHaveCount(0);
        await expect(page.getByRole("group", { name: "Dashboard timeframe" })).toBeVisible();
        await expect(page.getByText("Revenue Trend", { exact: true })).toBeAttached();
        await expect(revenueChart).toHaveCSS("height", `${chartHeight}px`);
        await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible();
        await expect(page.getByText("Loading calendar events", { exact: true })).toBeAttached();
        await expect(page.getByText("No events for this day", { exact: true })).toHaveCount(0);
      } finally {
        releaseDashboard();
        releaseMeetings();
      }

      await expect(page.getByText("No events for this day", { exact: true })).toBeVisible();
    });

    test("calendar keeps its date controls during the first request and reload", async ({ page }, testInfo) => {
      for (const reload of [false, true]) {
        let release!: () => void;
        const responseGate = new Promise<void>((resolve) => { release = resolve; });
        await page.route("**/api/crm/calendar?**", async (route) => {
          await responseGate;
          await route.fulfill({ json: { success: true, data: [] } });
        });
        try {
          if (reload) await page.reload();
          else await page.goto("/calendar");
          const status = page.getByRole("status").filter({ hasText: "Loading calendar events" });
          await expect(status).toBeAttached();
          await expect(page.getByRole("button", { name: "Next period" })).toBeVisible();
          const title = page.getByRole("main").getByRole("heading", { level: 1 });
          await expect(title).toBeVisible();
          expect(await title.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
          await expect(page.getByText("No calendar events yet", { exact: true })).toHaveCount(0);
          if (!reload) await page.screenshot({ path: testInfo.outputPath("calendar-loading.png"), animations: "disabled" });
        } finally {
          release();
        }
        await expect(page.getByText("No calendar events yet", { exact: true })).toBeVisible();
        if (!reload) await page.screenshot({ path: testInfo.outputPath("calendar-empty.png"), animations: "disabled" });
        await page.unroute("**/api/crm/calendar?**");
      }
    });

    test("calendar renders events after loading and opens event details", async ({ page }, testInfo) => {
      const start = new Date();
      start.setHours(12, 0, 0, 0);
      let release!: () => void;
      const responseGate = new Promise<void>((resolve) => { release = resolve; });
      await page.route("**/api/crm/calendar?**", async (route) => {
        await responseGate;
        await route.fulfill({
          json: { success: true, data: [{
            id: "event-fixture", title: "Test meeting", type: "MEETING", source: "meeting",
            startTime: start.toISOString(), endTime: new Date(start.getTime() + 3600000).toISOString(),
          }] },
        });
      });
      try {
        await page.goto("/calendar");
        await expect(page.getByRole("status").filter({ hasText: "Loading calendar events" })).toBeAttached();
        await page.screenshot({ path: testInfo.outputPath("calendar-loading.png"), animations: "disabled" });
      } finally {
        release();
      }
      const schedule = page.getByRole("region", { name: "Monthly schedule" });
      const meeting = schedule.getByRole("button", { name: /Test meeting/ });
      await expect(meeting).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath("calendar-loaded.png"), animations: "disabled" });
      await meeting.click();
      await expect(page.getByRole("dialog", { name: "Test meeting" })).toBeVisible();
    });

    test("quotation PDF recovers from an error with the document skeleton", async ({ page }, testInfo) => {
      let succeed = false;
      let release!: () => void;
      const responseGate = new Promise<void>((resolve) => { release = resolve; });
      await page.route("**/api/crm/quotations/quote-fixture", async (route) => {
        if (!succeed) return route.fulfill({ status: 404, json: { success: false, error: "Unavailable" } });
        await responseGate;
        await route.fulfill({
          json: {
            success: true,
            data: {
              id: "quote-fixture", quoteId: "Q-TEST", projectTitle: "Test proposal",
              client: "Fixture customer", quotationDate: "2026-12-01",
              branding: { name: "Test workspace", address: "Fixture address", filenamePrefix: "" },
              projects: [{
                id: "fixture-project", name: "Test proposal", amount: 1000,
                services: ["Discovery", "Planning", "Delivery"].map((name) => ({
                  id: name.toLowerCase(), name, description: "Example scope item",
                })),
              }],
            },
          },
        });
      });

      await page.goto("/quotations/quote-fixture/pdf");
      await expect(page.getByText("Unable to load quotation.")).toBeVisible();
      succeed = true;
      try {
        await page.getByRole("button", { name: "Try again" }).click();
        await expect(page.getByRole("status").filter({ hasText: "Loading quotation document" })).toBeAttached();
        await expect(page.getByRole("link", { name: "Back to quotations" })).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath("quotation-loading.png"), animations: "disabled" });
      } finally {
        release();
      }
      await expect(page.getByRole("article", { name: "Quotation document" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
      await expect(page.getByText("₹1,000.00", { exact: true })).toHaveCSS("white-space", "nowrap");
      await page.screenshot({ path: testInfo.outputPath("quotation-loaded.png"), animations: "disabled" });
    });
  });
}
