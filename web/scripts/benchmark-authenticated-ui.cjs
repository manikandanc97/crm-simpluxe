// Safe, isolated local production benchmark using loopback mock Supabase auth.
// NEVER uses production/demo credentials or connects to remote databases.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const base = process.env.BENCH_BASE_URL || "http://127.0.0.1:3100";
const baseHost = new URL(base).hostname;
if (baseHost !== "127.0.0.1" && baseHost !== "localhost") {
  throw new Error(`Refusing to run mock-auth benchmark against non-loopback host: ${baseHost}`);
}

const AUTH_PORT = 54321;
const TENANT_ID = "bench-tenant-001";
const USER_ID = "ac6d82fa-4ecc-4b66-955c-85c315c73872";

const syntheticUser = {
  id: USER_ID,
  email: "bench-user@example.test",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
};

function makeCookieValue() {
  const enc = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const header = enc({ alg: "HS256", typ: "JWT" });
  const claims = enc({
    sub: syntheticUser.id,
    aud: syntheticUser.aud,
    role: syntheticUser.role,
    exp: expiresAt,
    aal: "aal1",
    email_verified: true,
  });
  return (
    "base64-" +
    enc({
      access_token: `${header}.${claims}.synthetic`,
      refresh_token: "synthetic",
      expires_at: expiresAt,
      user: syntheticUser,
    })
  );
}

// Representative synthetic CRM datasets
const now = new Date();
const iso = (offsetDays = 0) => new Date(now.getTime() + offsetDays * 86400000).toISOString();

const COMPANIES = Array.from({ length: 15 }, (_, i) => ({
  id: `comp-${i + 1}`,
  name: `Acme Corp ${i + 1}`,
  industry: ["Software", "Finance", "Healthcare", "Retail"][i % 4],
  website: `https://acme${i + 1}.example.test`,
  phone: `+91 98000000${String(i).padStart(2, "0")}`,
  email: `contact@acme${i + 1}.example.test`,
  city: "Chennai",
  country: "India",
  createdAt: iso(-i * 3),
}));

const CUSTOMERS = Array.from({ length: 20 }, (_, i) => ({
  id: `cust-${i + 1}`,
  fullName: `Contact ${i + 1}`,
  name: `Contact ${i + 1}`,
  email: `contact${i + 1}@example.test`,
  phone: `+91 97000000${String(i).padStart(2, "0")}`,
  companyName: COMPANIES[i % COMPANIES.length].name,
  companyId: COMPANIES[i % COMPANIES.length].id,
  status: i % 3 === 0 ? "ACTIVE" : "PROSPECT",
  source: ["Website", "Referral", "LinkedIn"][i % 3],
  createdAt: iso(-i * 2),
}));

const LEADS = Array.from({ length: 20 }, (_, i) => ({
  id: `lead-${i + 1}`,
  fullName: `Lead ${i + 1}`,
  name: `Lead ${i + 1}`,
  email: `lead${i + 1}@example.test`,
  phone: `+91 96000000${String(i).padStart(2, "0")}`,
  company: COMPANIES[i % COMPANIES.length].name,
  status: ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL"][i % 4],
  value: 25000 + i * 5000,
  source: ["Website", "Referral", "Cold Call"][i % 3],
  createdAt: iso(-i),
}));

const DEALS = Array.from({ length: 12 }, (_, i) => ({
  id: `deal-${i + 1}`,
  title: `CRM Implementation ${i + 1}`,
  value: 100000 + i * 25000,
  stage: ["LEAD", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "CLOSED_WON"][i % 5],
  probability: [20, 40, 60, 80, 100][i % 5],
  currency: "INR",
  company: { id: COMPANIES[i % COMPANIES.length].id, name: COMPANIES[i % COMPANIES.length].name },
  expectedCloseDate: iso(i * 5 + 7),
  createdAt: iso(-i * 4),
}));

const TASKS = Array.from({ length: 15 }, (_, i) => ({
  id: `task-${i + 1}`,
  title: `Follow up item ${i + 1}`,
  status: ["TODO", "IN_PROGRESS", "COMPLETED"][i % 3],
  priority: ["LOW", "MEDIUM", "HIGH"][i % 3],
  dueDate: iso(i - 2),
  createdAt: iso(-i),
}));

const PROJECTS = Array.from({ length: 8 }, (_, i) => ({
  id: `proj-${i + 1}`,
  name: `Project Alpha ${i + 1}`,
  status: ["PLANNING", "IN_PROGRESS", "COMPLETED"][i % 3],
  currency: "INR",
  taxBasis: "EXCLUSIVE_OF_TAX",
  contractValue: 250000 + i * 50000,
  subtotal: 250000 + i * 50000,
  taxAmount: 45000,
  totalValue: 295000 + i * 50000,
  paidAmount: 100000,
  balanceDue: 195000 + i * 50000,
  canViewFinancials: true,
  company: { id: COMPANIES[i % COMPANIES.length].id, name: COMPANIES[i % COMPANIES.length].name },
  customer: { id: CUSTOMERS[i % CUSTOMERS.length].id, name: CUSTOMERS[i % CUSTOMERS.length].name },
  createdAt: iso(-i * 6),
}));

const QUOTATIONS = Array.from({ length: 10 }, (_, i) => ({
  id: `quote-${i + 1}`,
  quoteId: `Q-2026-${String(i + 1).padStart(3, "0")}`,
  projectTitle: `Proposal ${i + 1}`,
  client: CUSTOMERS[i % CUSTOMERS.length].name,
  status: ["DRAFT", "SENT", "ACCEPTED"][i % 3],
  totalAmount: 120000 + i * 15000,
  subtotal: 120000 + i * 15000,
  currency: "INR",
  quotationDate: iso(-i * 2),
  createdAt: iso(-i * 2),
}));

const INVOICES = Array.from({ length: 10 }, (_, i) => ({
  id: `inv-${i + 1}`,
  invoiceNumber: `INV-2026-${String(i + 1).padStart(3, "0")}`,
  clientName: CUSTOMERS[i % CUSTOMERS.length].name,
  status: ["DRAFT", "SENT", "PAID", "OVERDUE"][i % 4],
  totalAmount: 118000 + i * 10000,
  paidAmount: i % 4 === 2 ? 118000 + i * 10000 : 0,
  balanceDue: i % 4 === 2 ? 0 : 118000 + i * 10000,
  currency: "INR",
  issueDate: iso(-i * 5),
  dueDate: iso(30 - i * 5),
  createdAt: iso(-i * 5),
}));

const CALENDAR_EVENTS = Array.from({ length: 8 }, (_, i) => ({
  id: `evt-${i + 1}`,
  title: `Client Sync ${i + 1}`,
  type: ["MEETING", "TASK", "FOLLOW_UP"][i % 3],
  source: "meeting",
  startTime: iso(i - 1),
  endTime: new Date(now.getTime() + (i - 1) * 86400000 + 3600000).toISOString(),
}));

function mockApiPayload(pathname) {
  if (pathname === "/api/auth/me") {
    return {
      user: {
        ...syntheticUser,
        name: "Benchmark User",
        role: "ADMIN",
        status: "ACTIVE",
        tenantId: TENANT_ID,
        companyName: "Benchmark Workspace",
        isSuperAdmin: false,
        isOrgOwner: true,
        permissions: ["*"],
        currency: "INR",
      },
    };
  }
  if (pathname === "/api/crm/dashboard") {
    return {
      hasWorkspaceData: true,
      stats: { totalLeads: 20, totalCustomers: 20, totalDeals: 12, revenue: 1250000, pendingInvoices: 4 },
      kpis: [
        { key: "revenue", label: "Revenue", value: 1250000, change: 12.4 },
        { key: "leads", label: "Leads", value: 20, change: 5.0 },
        { key: "deals", label: "Active Deals", value: 12, change: 8.2 },
        { key: "conversion", label: "Conversion", value: 28.5, change: 2.1 },
      ],
      pipelineSummary: [],
      recentActivities: [],
      upcomingTasks: TASKS.slice(0, 5),
      revenueTarget: { targetAmount: 2000000, achievedAmount: 1250000, percentage: 62.5 },
    };
  }
  if (pathname === "/api/crm/reports") {
    return {
      stats: [
        { title: "Total Leads", value: "20" },
        { title: "Total Customers", value: "20" },
        { title: "Total Revenue", value: "1250000" },
      ],
      revenueByMonth: [
        { month: "Oct", revenue: 350000 },
        { month: "Nov", revenue: 420000 },
        { month: "Dec", revenue: 480000 },
      ],
      leadSources: [{ source: "Website", count: 10 }, { source: "Referral", count: 10 }],
      revenueTarget: { targetAmount: 2000000, achievedAmount: 1250000, percentage: 62.5 },
    };
  }
  if (pathname === "/api/crm/notifications") return { notifications: [], unreadCount: 0 };
  if (pathname === "/api/crm/companies") return { companies: COMPANIES, data: COMPANIES, pagination: { total: COMPANIES.length, page: 1, limit: 20 } };
  if (pathname === "/api/crm/customers") return { customers: CUSTOMERS, data: CUSTOMERS, pagination: { total: CUSTOMERS.length, page: 1, limit: 20 } };
  if (pathname === "/api/crm/leads") return { leads: LEADS, data: LEADS, pagination: { total: LEADS.length, page: 1, limit: 20 } };
  if (pathname === "/api/crm/deals") return { deals: DEALS, data: DEALS, pagination: { total: DEALS.length, page: 1, limit: 20 } };
  if (pathname === "/api/crm/tasks") return { tasks: TASKS, data: TASKS, pagination: { total: TASKS.length, page: 1, limit: 20 } };
  if (pathname === "/api/crm/calendar") return CALENDAR_EVENTS;
  if (pathname === "/api/crm/projects/proj-1") return { ...PROJECTS[0], invoices: INVOICES.slice(0, 2), payments: [], allocations: [] };
  if (pathname === "/api/crm/projects") return { projects: PROJECTS, data: PROJECTS, pagination: { total: PROJECTS.length, page: 1, limit: 20 } };
  if (pathname === "/api/crm/quotations") return { quotations: QUOTATIONS, data: QUOTATIONS, pagination: { total: QUOTATIONS.length, page: 1, limit: 20 } };
  if (pathname === "/api/crm/invoices") return { invoices: INVOICES, data: INVOICES, pagination: { total: INVOICES.length, page: 1, limit: 20 } };
  if (pathname === "/api/crm/workspace") return { id: TENANT_ID, name: "Benchmark Workspace", currency: "INR", timezone: "Asia/Kolkata" };
  return {};
}

const ROUTES = [
  { name: "Dashboard", path: "/" },
  { name: "Contacts", path: "/contacts" },
  { name: "Companies", path: "/companies" },
  { name: "Leads", path: "/leads" },
  { name: "Deals", path: "/deals" },
  { name: "Tasks", path: "/tasks" },
  { name: "Calendar", path: "/calendar" },
  { name: "Projects", path: "/projects" },
  { name: "Project Details", path: "/projects/proj-1" },
  { name: "Quotations", path: "/quotations" },
  { name: "Invoices", path: "/invoices" },
  { name: "Reports", path: "/reports" },
  { name: "Settings", path: "/settings" },
];

async function collectMetrics(page) {
  return page.evaluate(async () => {
    const n = performance.getEntriesByType("navigation").at(-1);
    const paints = performance.getEntriesByType("paint");
    const fcp = paints.find((p) => p.name === "first-contentful-paint")?.startTime ?? null;
    const cls = performance
      .getEntriesByType("layout-shift")
      .filter((x) => !x.hadRecentInput)
      .reduce((a, x) => a + x.value, 0);
    const lcp = await new Promise((resolve) => {
      let last = null;
      try {
        const obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            last = entry.startTime;
          }
        });
        obs.observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(() => {
          obs.disconnect();
          resolve(last);
        }, 120);
      } catch {
        resolve(null);
      }
    });
    const resources = performance.getEntriesByType("resource");
    const js = resources.filter((r) => {
      try {
        return new URL(r.name).pathname.endsWith(".js");
      } catch {
        return false;
      }
    });
    return {
      ttfbMs: n ? Math.round(n.responseStart - n.requestStart) : null,
      dclMs: n ? Math.round(n.domContentLoadedEventEnd) : null,
      loadMs: n ? Math.round(n.loadEventEnd) : null,
      fcpMs: fcp !== null ? Math.round(fcp) : null,
      lcpMs: lcp !== null ? Math.round(lcp) : null,
      cls: Number(cls.toFixed(4)),
      jsCount: js.length,
      jsTransferBytes: js.reduce((sum, r) => sum + (r.transferSize || 0), 0),
      jsDecodedBytes: js.reduce((sum, r) => sum + (r.decodedBodySize || 0), 0),
    };
  });
}

function summarizeDuplicates(reqs) {
  const counts = new Map();
  for (const r of reqs) {
    const k = `${r.method} ${r.url}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const dupes = [];
  for (const [key, count] of counts.entries()) {
    if (count > 1) dupes.push({ request: key, count });
  }
  return dupes;
}

async function main() {
  const authServer = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.method === "GET" && req.url === "/auth/v1/user") {
      res.end(JSON.stringify(syntheticUser));
    } else {
      res.writeHead(404).end("{}");
    }
  });

  await new Promise((resolve, reject) => {
    authServer.once("error", reject).listen(AUTH_PORT, "127.0.0.1", resolve);
  });

  const browser = await chromium.launch({ headless: true });
  const results = [];
  const navTransitions = [];

  try {
    for (const r of ROUTES) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addCookies([{ name: "sb-127-auth-token", value: makeCookieValue(), url: base }]);
      const page = await ctx.newPage();

      let currentReqs = [];
      let consoleErrors = [];
      let pageErrors = [];

      page.on("request", (req) => {
        try {
          const u = new URL(req.url());
          if (u.pathname.startsWith("/api/")) {
            currentReqs.push({ method: req.method(), url: u.pathname + u.search });
          }
        } catch {}
      });
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.route("**/api/**", async (route) => {
        const u = new URL(route.request().url());
        if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") {
          return route.abort();
        }
        const data = mockApiPayload(u.pathname);
        await route.fulfill({ json: { success: true, data } });
      });

      // Cold load
      currentReqs = [];
      const coldStart = performance.now();
      await page.goto(base + r.path, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(300);
      const coldElapsedMs = Math.round(performance.now() - coldStart);
      const coldMetrics = await collectMetrics(page);
      const coldApiCount = currentReqs.length;
      const coldReqsSaved = currentReqs.map((x) => `${x.method} ${x.url}`);
      const coldDupes = summarizeDuplicates(currentReqs);

      // Warm reload
      currentReqs = [];
      const warmStart = performance.now();
      await page.reload({ waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(250);
      const warmElapsedMs = Math.round(performance.now() - warmStart);
      const warmMetrics = await collectMetrics(page);
      const warmApiCount = currentReqs.length;
      const warmDupes = summarizeDuplicates(currentReqs);

      results.push({
        module: r.name,
        path: r.path,
        finalPath: new URL(page.url()).pathname,
        cold: { elapsedMs: coldElapsedMs, ...coldMetrics, apiCount: coldApiCount, apis: coldReqsSaved, duplicateApis: coldDupes },
        warm: { elapsedMs: warmElapsedMs, ...warmMetrics, apiCount: warmApiCount, duplicateApis: warmDupes },
        consoleErrorCount: consoleErrors.length,
        pageErrorCount: pageErrors.length,
      });

      await ctx.close();
      process.stdout.write(
        `${r.name.padEnd(16)} cold=${String(coldElapsedMs).padStart(4)}ms warm=${String(warmElapsedMs).padStart(4)}ms lcp=${coldMetrics.lcpMs}ms cls=${coldMetrics.cls} apis=${coldApiCount} dupes=${coldDupes.length} js=${Math.round(coldMetrics.jsTransferBytes / 1024)}KB\n`
      );
    }

    // Measure client-side navigation between sidebar modules
    const navCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await navCtx.addCookies([{ name: "sb-127-auth-token", value: makeCookieValue(), url: base }]);
    const navPage = await navCtx.newPage();
    await navPage.route("**/api/**", async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return route.abort();
      await route.fulfill({ json: { success: true, data: mockApiPayload(u.pathname) } });
    });
    await navPage.goto(base + "/", { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
    await navPage.waitForTimeout(300);

    for (const label of ["Contacts", "Companies", "Deals", "Tasks", "Calendar", "Projects", "Quotations", "Invoices", "Reports", "Settings"]) {
      const link = navPage.getByRole("complementary").getByRole("link", { name: label, exact: true }).first();
      if ((await link.count()) === 0) continue;
      try {
        const t0 = performance.now();
        await link.click({ timeout: 5000 });
        await navPage.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
        const dt = Math.round(performance.now() - t0);
        navTransitions.push({ target: label, clientNavMs: dt, url: new URL(navPage.url()).pathname });
      } catch (e) {
        navTransitions.push({ target: label, clientNavMs: null, error: e.name, url: new URL(navPage.url()).pathname });
      }
    }
    await navCtx.close();

    const outPath = path.join(__dirname, "..", "..", "docs", "performance", "phase-2-authenticated-local-raw.json");
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          environment: "local production build (isolated loopback mock Supabase auth)",
          base,
          results,
          navTransitions,
        },
        null,
        2
      )
    );
    process.stdout.write(`Saved ${outPath}\n`);
  } finally {
    await browser.close();
    authServer.close(() => {});
  }
}

main().catch((err) => {
  process.stderr.write(`${err.name}: ${err.message}\n`);
  process.exitCode = 1;
});
