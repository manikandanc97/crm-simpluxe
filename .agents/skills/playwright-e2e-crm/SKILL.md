---
name: playwright-e2e-crm
description: Write or review Simpluxe CRM Playwright coverage for authenticated workflows, CRUD, permissions, tenant switches, accessibility, and regressions.
---

# playwright-e2e-crm

- Work from `web/`. Read the [main config](../../../web/playwright.config.ts), [package scripts](../../../web/package.json), and nearby specs. Playwright 1.62.1 and @axe-core/playwright 4.12.1 were verified at setup.
- Use the existing isolated browser suite for mocked flows and the regression config for contract and service coverage. Keep the configured single worker unless the suite's session isolation changes. For authenticated browser tests, follow the existing storage-state or mock setup for that suite. Keep authentication artifacts out of source control.
- Confirm the app, database, Supabase, and other service targets are isolated before executing anything that can mutate data. A localhost app URL alone does not establish backend isolation. Use synthetic accounts and unique records, scope cleanup to owned fixtures, and never run destructive tests against production. Treat `playwright.postgres.config.ts` as explicit opt-in for a disposable PostgreSQL target.
- Use accessible role or label locators, web-first assertions, and observable outcomes. Cover CRUD persistence and error paths, role and cross-tenant denials, and stale state after tenant switches. Assert the server denial where the workflow depends on authorization. Use axe for relevant screen states alongside keyboard or focus assertions.
- See [Playwright test isolation](https://playwright.dev/docs/browser-contexts) and [authentication](https://playwright.dev/docs/auth).
