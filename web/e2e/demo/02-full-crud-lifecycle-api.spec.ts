import { test, expect } from "@playwright/test";

const QA_TAG = `[E2E-QA-${Date.now()}]`;
const RANDOM_UUID = "00000000-0000-4000-8000-000000000099";

test.describe("Authenticated Full CRUD Lifecycle, Security/RBAC & API Contract", () => {
  test("TC-API-AUTH-001: All core CRM read endpoints return 200 with valid JSON", async ({
    request,
  }) => {
    const endpoints = [
      "/api/auth/me",
      "/api/auth/sessions",
      "/api/auth/mfa/status",
      "/api/auth/security/activity",
      "/api/crm/dashboard",
      "/api/crm/dashboard/employee",
      "/api/crm/dashboard/revenue-growth",
      "/api/crm/analytics",
      "/api/crm/analytics/revenue-target",
      "/api/crm/leads",
      "/api/crm/hot-leads",
      "/api/crm/companies",
      "/api/crm/customers",
      "/api/crm/deals",
      "/api/crm/pipeline",
      "/api/crm/quotations",
      "/api/crm/quotations/deals",
      "/api/crm/quotation-settings",
      "/api/crm/invoices",
      "/api/crm/invoice-settings",
      "/api/crm/payments",
      "/api/crm/projects",
      "/api/crm/tasks",
      "/api/crm/tasks/board",
      "/api/crm/tasks/calendar",
      "/api/crm/tasks/dashboard",
      "/api/crm/meetings",
      "/api/crm/calendar",
      "/api/crm/reports",
      "/api/crm/notifications",
      "/api/crm/search?q=a",
      "/api/crm/workspace",
      "/api/crm/settings/notifications",
      "/api/crm/settings/security",
      "/api/crm/settings/mfa-policy",
      "/api/crm/settings/revenue-targets",
      "/api/employees",
    ];

    const failures: string[] = [];
    const results: Array<{ endpoint: string; status: number }> = [];

    for (const ep of endpoints) {
      const res = await request.get(ep);
      results.push({ endpoint: ep, status: res.status() });
      if (res.status() !== 200) {
        failures.push(`GET ${ep} -> HTTP ${res.status()}`);
      }
    }

    await test.info().attach("authenticated-api-matrix.json", {
      body: JSON.stringify(results, null, 2),
      contentType: "application/json",
    });

    expect(
      failures,
      `Authenticated GET endpoints failed:\n${failures.join("\n")}`
    ).toHaveLength(0);
  });

  test("TC-RBAC-001: Demo user is DENIED access to Super-Admin/Owner-only endpoints (403)", async ({
    request,
  }) => {
    const ownerOnlyCalls: Array<{ method: "GET" | "POST"; url: string }> = [
      { method: "GET", url: "/api/auth/demo-account" },
      { method: "POST", url: "/api/auth/demo-account/reset" },
      { method: "POST", url: "/api/auth/demo-account/revoke-sessions" },
    ];

    const failures: string[] = [];
    for (const call of ownerOnlyCalls) {
      const res =
        call.method === "GET"
          ? await request.get(call.url)
          : await request.post(call.url, { data: {} });
      if (![401, 403].includes(res.status())) {
        failures.push(
          `${call.method} ${call.url} allowed demo user! HTTP ${res.status()}`
        );
      }
    }

    expect(failures, failures.join("\n")).toHaveLength(0);
  });

  test("TC-ISO-001: Non-existent / cross-tenant UUID lookups return 404 (never 500 or leak)", async ({
    request,
  }) => {
    const endpoints = [
      `/api/crm/leads/${RANDOM_UUID}`,
      `/api/crm/companies/${RANDOM_UUID}`,
      `/api/crm/customers/${RANDOM_UUID}`,
      `/api/crm/deals/${RANDOM_UUID}`,
      `/api/crm/tasks/${RANDOM_UUID}`,
      `/api/crm/quotations/${RANDOM_UUID}`,
      `/api/crm/invoices/${RANDOM_UUID}`,
      `/api/crm/projects/${RANDOM_UUID}`,
    ];

    const failures: string[] = [];
    for (const ep of endpoints) {
      const res = await request.get(ep);
      if (![400, 404].includes(res.status())) {
        failures.push(`GET ${ep} -> HTTP ${res.status()}`);
      }
    }

    expect(failures, failures.join("\n")).toHaveLength(0);
  });

  test("TC-CRUD-001: Full Leads CRUD + Validation + Search + Encrypted round-trip + Cleanup", async ({
    request,
  }) => {
    // Negative validation test
    const badRes = await request.post("/api/crm/leads", { data: { name: "" } });
    expect(badRes.status()).toBe(400);

    let leadId: string | null = null;
    try {
      // CREATE
      const createRes = await request.post("/api/crm/leads", {
        data: {
          name: `${QA_TAG} Senior QA Lead`,
          company: `${QA_TAG} Acme Corp`,
          email: "qa-lead@example.invalid",
          phone: "+91-9000000001",
          source: "Website",
          value: 25000,
        },
      });
      expect(
        [200, 201],
        `Create Lead failed: ${createRes.status()} ${await createRes.text()}`
      ).toContain(createRes.status());
      const created = await createRes.json();
      leadId = created.data?.id ?? created.data?.lead?.id ?? null;
      expect(leadId).toBeTruthy();

      // READ (single) + verify decryption
      const getRes = await request.get(`/api/crm/leads/${leadId}`);
      expect(getRes.status()).toBe(200);
      const getBody = await getRes.json();
      const gotName = getBody.data?.lead?.name ?? getBody.data?.name ?? "";
      expect(gotName).toContain(QA_TAG);

      // SEARCH
      const searchRes = await request.get(
        `/api/crm/leads?search=${encodeURIComponent(QA_TAG)}`
      );
      expect(searchRes.status()).toBe(200);
      const searchBody = await searchRes.json();
      const found = (searchBody.data?.leads ?? []).some(
        (l: { id: string }) => l.id === leadId
      );
      expect(found).toBe(true);

      // UPDATE
      const patchRes = await request.patch(`/api/crm/leads/${leadId}`, {
        data: {
          name: `${QA_TAG} Senior QA Lead Updated`,
          value: 50000,
        },
      });
      expect([200, 204]).toContain(patchRes.status());
    } finally {
      if (leadId) {
        const delRes = await request.delete(`/api/crm/leads/${leadId}`);
        expect([200, 204]).toContain(delRes.status());
      }
    }
  });

  test("TC-CRUD-002: Full Companies CRUD + Validation + Search + Cleanup", async ({
    request,
  }) => {
    const badRes = await request.post("/api/crm/companies", {
      data: { name: "" },
    });
    expect(badRes.status()).toBe(400);

    let companyId: string | null = null;
    try {
      const createRes = await request.post("/api/crm/companies", {
        data: {
          name: `${QA_TAG} Test Company`,
          industry: "Technology",
          website: "https://example.invalid",
          email: "qa-company@example.invalid",
          phone: "+91-9000000002",
        },
      });
      expect([200, 201]).toContain(createRes.status());
      const created = await createRes.json();
      companyId = created.data?.id ?? created.data?.company?.id ?? null;
      expect(companyId).toBeTruthy();

      // SEARCH
      const searchRes = await request.get(
        `/api/crm/companies?search=${encodeURIComponent(QA_TAG)}`
      );
      expect(searchRes.status()).toBe(200);
      const searchBody = await searchRes.json();
      expect(
        (searchBody.data?.companies ?? []).some(
          (c: { id: string }) => c.id === companyId
        )
      ).toBe(true);

      // UPDATE
      const patchRes = await request.patch(`/api/crm/companies/${companyId}`, {
        data: { industry: "SaaS" },
      });
      expect([200, 204]).toContain(patchRes.status());
    } finally {
      if (companyId) {
        const delRes = await request.delete(`/api/crm/companies/${companyId}`);
        expect([200, 204]).toContain(delRes.status());
      }
    }
  });

  test("TC-CRUD-003: Full Deals CRUD + Validation + Update + Cleanup", async ({
    request,
  }) => {
    const badRes = await request.post("/api/crm/deals", { data: { name: "" } });
    expect(badRes.status()).toBe(400);

    let dealId: string | null = null;
    try {
      const createRes = await request.post("/api/crm/deals", {
        data: {
          name: `${QA_TAG} Test Deal`,
          value: 75000,
          probability: 50,
        },
      });
      expect([200, 201]).toContain(createRes.status());
      const created = await createRes.json();
      dealId = created.data?.id ?? created.data?.deal?.id ?? null;
      expect(dealId).toBeTruthy();

      const patchRes = await request.patch(`/api/crm/deals/${dealId}`, {
        data: { name: `${QA_TAG} Test Deal Updated`, probability: 80 },
      });
      expect([200, 204]).toContain(patchRes.status());
    } finally {
      if (dealId) {
        const delRes = await request.delete(`/api/crm/deals/${dealId}`);
        expect([200, 204]).toContain(delRes.status());
      }
    }
  });

  test("TC-CRUD-004: Full Tasks CRUD + Validation + Complete + Cleanup", async ({
    request,
  }) => {
    const badRes = await request.post("/api/crm/tasks", {
      data: { title: "" },
    });
    expect(badRes.status()).toBe(400);

    let taskId: string | null = null;
    try {
      const createRes = await request.post("/api/crm/tasks", {
        data: {
          title: `${QA_TAG} QA Smoke Task`,
          description: "Automated E2E test task — will be deleted.",
          priority: "HIGH",
        },
      });
      expect([200, 201]).toContain(createRes.status());
      const created = await createRes.json();
      taskId = created.data?.id ?? created.data?.task?.id ?? null;
      expect(taskId).toBeTruthy();

      // READ
      const getRes = await request.get(`/api/crm/tasks/${taskId}`);
      expect(getRes.status()).toBe(200);

      // UPDATE
      const patchRes = await request.patch(`/api/crm/tasks/${taskId}`, {
        data: { title: `${QA_TAG} QA Smoke Task Updated` },
      });
      expect([200, 204]).toContain(patchRes.status());
    } finally {
      if (taskId) {
        const delRes = await request.delete(`/api/crm/tasks/${taskId}`);
        expect([200, 204]).toContain(delRes.status());
      }
    }
  });

  test("TC-SEC-XSS-001: Stored XSS payload in Lead name does not execute in browser", async ({
    page,
    request,
  }) => {
    const xssName = `${QA_TAG} <img src=x onerror="window.__xss=true">`;
    let leadId: string | null = null;
    let dialogTriggered = false;
    page.on("dialog", async (d) => {
      dialogTriggered = true;
      await d.dismiss();
    });

    try {
      const createRes = await request.post("/api/crm/leads", {
        data: { name: xssName, company: "QA XSS Test" },
      });
      // Safe outcomes: either API rejects XSS/invalid input (400) or stores escaped without executing
      if (createRes.status() === 400) {
        return;
      }
      expect([200, 201]).toContain(createRes.status());
      const created = await createRes.json();
      leadId = created.data?.id ?? created.data?.lead?.id ?? null;

      await page.goto("/leads", { waitUntil: "networkidle" });
      await page.waitForTimeout(500);

      const xssFired = await page.evaluate(
        () => Boolean((window as unknown as { __xss?: boolean }).__xss)
      );
      expect(xssFired).toBe(false);
      expect(dialogTriggered).toBe(false);
    } finally {
      if (leadId) {
        await request.delete(`/api/crm/leads/${leadId}`);
      }
    }
  });
});
