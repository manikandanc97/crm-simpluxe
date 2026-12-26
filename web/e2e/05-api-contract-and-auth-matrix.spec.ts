import { test, expect } from "@playwright/test";

const PROTECTED_GET_APIS = [
  "/api/auth/me",
  "/api/auth/sessions",
  "/api/auth/mfa/status",
  "/api/auth/security/activity",
  "/api/auth/demo-account",
  "/api/auth/privacy/export-data",
  "/api/crm/analytics",
  "/api/crm/analytics/revenue-target",
  "/api/crm/calendar",
  "/api/crm/companies",
  "/api/crm/customers",
  "/api/crm/dashboard",
  "/api/crm/dashboard/employee",
  "/api/crm/dashboard/revenue-growth",
  "/api/crm/deals",
  "/api/crm/hot-leads",
  "/api/crm/invoice-settings",
  "/api/crm/invoices",
  "/api/crm/leads",
  "/api/crm/meetings",
  "/api/crm/notifications",
  "/api/crm/payments",
  "/api/crm/pipeline",
  "/api/crm/projects",
  "/api/crm/quotation-settings",
  "/api/crm/quotations",
  "/api/crm/quotations/deals",
  "/api/crm/reports",
  "/api/crm/search?q=test",
  "/api/crm/settings/mfa-policy",
  "/api/crm/settings/notifications",
  "/api/crm/settings/revenue-targets",
  "/api/crm/settings/security",
  "/api/crm/tasks",
  "/api/crm/tasks/board",
  "/api/crm/tasks/calendar",
  "/api/crm/tasks/dashboard",
  "/api/crm/workspace",
  "/api/employees",
];

const PROTECTED_POST_APIS = [
  "/api/crm/leads",
  "/api/crm/companies",
  "/api/crm/customers",
  "/api/crm/deals",
  "/api/crm/quotations",
  "/api/crm/invoices",
  "/api/crm/projects",
  "/api/crm/tasks",
  "/api/crm/meetings",
  "/api/crm/payments",
  "/api/auth/demo-account/reset",
  "/api/auth/demo-account/revoke-sessions",
];

test.describe("API Fail-Closed Authorization Matrix", () => {
  test("TC-API-001: Every protected GET endpoint rejects unauthenticated requests with 401/403", async ({
    request,
  }) => {
    const failures: string[] = [];

    for (const endpoint of PROTECTED_GET_APIS) {
      const res = await request.get(endpoint);
      if (![401, 403].includes(res.status())) {
        failures.push(`GET ${endpoint} returned HTTP ${res.status()}`);
      }
    }

    expect(
      failures,
      `Unauthenticated GET endpoints leaked or errored:\n${failures.join("\n")}`
    ).toHaveLength(0);
  });

  test("TC-API-002: Every protected POST endpoint rejects unauthenticated mutations with 401/403", async ({
    request,
  }) => {
    const failures: string[] = [];

    for (const endpoint of PROTECTED_POST_APIS) {
      const res = await request.post(endpoint, { data: { name: "qa-probe" } });
      if (![401, 403].includes(res.status())) {
        failures.push(`POST ${endpoint} returned HTTP ${res.status()}`);
      }
    }

    expect(
      failures,
      `Unauthenticated POST endpoints leaked or errored:\n${failures.join("\n")}`
    ).toHaveLength(0);
  });

  test("TC-API-003: Forged Bearer JWT token is rejected with 401 on protected endpoints", async ({
    request,
  }) => {
    const fakeBearer = {
      Authorization:
        "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJmYWtlLXVzZXItaWQiLCJyb2xlIjoiQURNSU4ifQ.invalid-signature",
    };

    const targets = [
      "/api/auth/me",
      "/api/crm/leads",
      "/api/crm/invoices",
      "/api/crm/dashboard",
      "/api/crm/workspace",
      "/api/auth/demo-account",
    ];

    const failures: string[] = [];
    for (const endpoint of targets) {
      const res = await request.get(endpoint, { headers: fakeBearer });
      if (![401, 403].includes(res.status())) {
        failures.push(
          `GET ${endpoint} with forged Bearer returned HTTP ${res.status()}`
        );
      }
    }

    expect(
      failures,
      `Forged Bearer token was NOT rejected:\n${failures.join("\n")}`
    ).toHaveLength(0);
  });
});
