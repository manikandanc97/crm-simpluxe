# Simpluxe CRM — Comprehensive Performance Audit, Optimization & Verification Report

**Date:** 2026-12-24  
**Workspace:** `d:\Projects\project\crm-simpluxe\web`  
**Stack:** Next.js `16.5.1` (App Router), React `19.2.4`, TypeScript `5`, Prisma `6.19.3`, PostgreSQL `17.12` (Supabase), TanStack Query `5.100.9`, Zustand `5.0.13`, Tailwind CSS `4`, Framer Motion `12.38.0`, Recharts `3.8.1`.  
**Environment:** Local Windows production build (`next build` + `next start -p 3100`, headless Chromium `1440×900`) and read-only queries against the configured hosted Supabase PostgreSQL pooler (`aws-0-ap-south-1.pooler.supabase.com:6543`, `?pgbouncer=true&connection_limit=3&pool_timeout=20`).  
**Safety compliance:** No production writes, no load tests against production, no modifications to real customer data, no schema or RLS weakening, no cross-tenant caching introduced.

---

## 1. Existing Performance Work & Architecture Audit

Compared to the prior Phase 1 (`docs/performance/phase-1-performance-audit.md`) and Phase 1B (`docs/performance/phase-1b-runtime-benchmark.md`) reports, the following optimizations were **already implemented** and preserved:

- **Region alignment:** `web/vercel.json` is now configured to `"regions": ["bom1"]` (Mumbai, aligned with the Supabase `ap-south-1` database pooler; previously `hnd1`).
- **Single-query auth context loading:** `web/lib/server/auth-context.ts` uses `loadUserWithMembershipsSingleQuery` (one PostgreSQL round-trip with `json_agg` instead of 3–4 sequential Prisma `include` queries) plus a 12 s in-memory `GET` auth cache (`AUTH_CACHE_TTL_MS = 12_000`, skipped on mutations and sensitive auth routes).
- **Encrypted list search correctness:** `web/app/api/crm/leads/route.ts`, `web/app/api/crm/customers/route.ts`, and `web/app/api/crm/companies/route.ts` now use cursor-batched `searchPage` (`web/lib/server/crm/search-page.ts`) instead of silently truncating at page 1 or 250 rows.
- **Package import optimization & code splitting:** `web/next.config.ts` sets `experimental.optimizePackageImports` for `lucide-react`, `recharts`, `date-fns`, `framer-motion`, and `radix-ui`; `web/app/providers.tsx` lazy-loads Framer Motion `domMax` via `<LazyMotion>`; major dashboard/report widgets, forms, and modals use `next/dynamic` (20 dynamic imports across routes/features).
- **TanStack Query defaults:** `staleTime: 2 min`, `gcTime: 10 min`, `refetchOnWindowFocus: false`, `retry: 1` in `web/app/providers.tsx`.
- **In-flight GET deduplication & session-epoch isolation:** `web/shared/lib/api/client.ts` deduplicates identical concurrent `GET` requests scoped by `authSessionEpoch`, currency, and `X-Tenant-Id`.
- **RLS hygiene:** Read-only `pg_policies` inspection returned 5 policies in `public`, with `0` policies using raw un-cached `auth.uid()`.
- **Loading skeletons:** Route-level `loading.tsx` files exist across dashboard routes including `/notifications`.

---

## 2. Performance Comparison (Comparable Before vs. After)

| Metric | Before | After | Improvement | Verification Environment |
|---|---:|---:|---:|---|
| Dashboard & Reports `revenueTarget` + `Payment` SUM (SQL) | 410.7 ms median (404.7–652.0 ms) | 285.0 ms median (278.9–292.5 ms) | **-125.7 ms (-30.6%)**, 2 → 1 DB round-trip | Read-only SQL micro-benchmark, hosted PG 17.12 (`ap-south-1`), n=5 warm |
| Project Detail invoice/payment/allocation fetch (SQL) | 418.8 ms median (407.8–423.6 ms) | 395.5 ms median (388.9–402.6 ms) | **-23.3 ms (-5.6%)**, serial → parallel, removed duplicate nested `paymentAllocations` | Read-only SQL micro-benchmark, hosted PG 17.12 (`ap-south-1`), n=5 warm |
| Cold `/login` TTFB | 7.8 ms median (p95 7.9 ms) | 8.9 ms median (p95 9.7 ms) | Flat (localhost noise) | Local prod build, Chromium headless, n=3 cold |
| Cold `/login` FCP | 112 ms median (p95 120 ms) | 112 ms median (p95 124 ms) | Flat (0%) | Local prod build, Chromium headless, n=3 cold |
| Cold `/login` LCP | 408 ms median (p95 448 ms) | 452 ms median (p95 496 ms) | Within variance (< 2.5 s target) | Local prod build, Chromium headless, n=3 cold |
| Cold `/login` CLS | 0 | 0 | Pass (≤ 0.1 target) | Local prod build, Chromium headless, n=3 cold |
| Cold `/login` DCL / Load | 92.1 / 162.2 ms | 82.3 / 144.1 ms | -9.8 ms / -18.1 ms | Local prod build, Chromium headless, n=3 cold |
| Warm `/login` TTFB | 5.8 ms median (p95 11.4 ms) | 4.6 ms median (p95 6.4 ms) | -1.2 ms | Local prod build, Chromium headless, n=5 warm |
| Warm `/login` FCP | 80 ms median (p95 228 ms) | 56 ms median (p95 64 ms) | -24 ms | Local prod build, Chromium headless, n=5 warm |
| Warm `/login` LCP | 236 ms median (p95 296 ms) | 232 ms median (p95 288 ms) | -4 ms | Local prod build, Chromium headless, n=5 warm |
| Cold `/login` JS transfer / decoded | 377,584 B / 1,195,552 B (22 files) | 377,584 B / 1,195,552 B (22 files) | Unchanged | Local prod build, Chromium headless |
| Cold `/login` CSS transfer | 43,037 B (3 files) | 43,037 B (3 files) | Unchanged | Local prod build, Chromium headless |
| Total build JS / CSS chunks | 181 JS (4,715,244 B) / 4 CSS (319,918 B) | 181 JS (4,716,234 B) / 4 CSS (319,918 B) | +990 B raw (+0.02%) | `.next/static/chunks` |
| DB `SELECT 1` RTT | 624 ms cold, 209 ms warm median | Unchanged (network RTT) | N/A | Hosted `ap-south-1` pooler, n=5 |
| Unauth API rejection (`/api/auth/me`, `/dashboard`, `/companies`, `/projects`, `/leads`, `/invoices`) | 3.4–4.7 ms median (p95 4.0–9.3 ms), all 401 | 3.3–4.6 ms median (p95 3.7–6.3 ms), all 401 | Flat | Local prod build, Node `fetch`, n=14 warm |

---

## 3. Module-Level Status & Measurements

Authenticated Playwright `storageState` (`web/playwright/.auth/user.json`) is not present in this workspace, so authenticated full-page browser timings were **not fabricated**. All blocked authenticated browser metrics are marked `Blocked (no auth state)`.

| Module | Before Load Time | After Load Time | API Calls Before/After | Status |
|---|---|---|---|---|
| Login (`/login`) | Cold DCL 92.1 ms / Load 162.2 ms; Warm DCL 24.1 ms / Load 43.2 ms | Cold DCL 82.3 ms / Load 144.1 ms; Warm DCL 24.8 ms / Load 41.6 ms | 0 / 0 | Measured (local prod) |
| Dashboard (`/`) | Blocked (no auth state) | Blocked (no auth state) | Eliminated 1 serial DB round-trip (`revenueTarget` + `payment.aggregate` combined) | Server SQL optimized & measured |
| Reports (`/reports`) | Blocked (no auth state) | Blocked (no auth state) | Eliminated 1 serial DB round-trip (`revenueTarget` + `payment.aggregate` combined) | Server SQL optimized & measured |
| Projects (`/projects`) | Blocked (no auth state) | Blocked (no auth state) | Removed duplicate nested `paymentAllocations` relation query; tenant-scoped cache key | Server & client cache optimized |
| Project Details (`/projects/[id]`) | Blocked (no auth state) | Blocked (no auth state) | Parallelized `invoice.findMany` into `Promise.all` & removed duplicate nested `paymentAllocations` | Server SQL optimized & measured |
| Invoices (`/invoices`) | Blocked (no auth state) | Blocked (no auth state) | Tenant/user-scoped TanStack Query keys | Client cache isolation hardened |
| Contacts (`/contacts`) | Blocked (no auth state) | Blocked (no auth state) | Tenant/user-scoped TanStack Query keys (`useCustomers`) | Client cache isolation hardened |
| Companies (`/companies`) | Blocked (no auth state) | Blocked (no auth state) | Tenant/user-scoped TanStack Query keys (`useCompanies`) | Client cache isolation hardened |
| Deals (`/deals`) | Blocked (no auth state) | Blocked (no auth state) | Unchanged (already read-only GET, bounded `take: 500`, cached decryption map) | Audited |
| Tasks (`/tasks`) | Blocked (no auth state) | Blocked (no auth state) | Unchanged | Audited |
| Calendar (`/calendar`) | Blocked (no auth state) | Blocked (no auth state) | Unchanged (parallel `Promise.all`, bounded `take: 500`) | Audited |
| Quotations (`/quotations`) | Blocked (no auth state) | Blocked (no auth state) | Unchanged (parallel `Promise.all` for list/count/groupBy) | Audited |
| Settings (`/settings`) | Blocked (no auth state) | Blocked (no auth state) | Unchanged (dynamic settings panels) | Audited |
| Demo Management | Blocked (no auth state) | Blocked (no auth state) | Unchanged | Audited |

---

## 4. Optimization Summary & Changed Files

### Implemented Optimizations

1. **HIGH — Eliminated serial `RevenueTarget` payment aggregation round-trip**
   - [dashboard.ts](file:///d:/Projects/project/crm-simpluxe/web/lib/server/insights/dashboard.ts): Replaced the `revenueTarget.findFirst` + post-`Promise.all` serial `payment.aggregate` with a single CTE `$queryRaw` query inside the main `Promise.all`. Also added missing `import type { Prisma } from "@prisma/client"`.
   - [reports.ts](file:///d:/Projects/project/crm-simpluxe/web/lib/server/insights/reports.ts): Same optimization inside `getReportsData`.
   - **Measured impact:** `410.7 ms → 285.0 ms` median (**-125.7 ms, -30.6%**) and removes a full serial tail hop after the 12-query `Promise.all`.

2. **HIGH — Parallelized `getProjectById` & removed duplicate nested `paymentAllocations` queries**
   - [projects.ts](file:///d:/Projects/project/crm-simpluxe/web/lib/server/crm/projects.ts):
     - In `getProjectById`: moved `prisma.invoice.findMany` into the existing `Promise.all` alongside `receiptsForCalc`, `allocationsForCalc`, and `snapshotEvent`; removed the redundant nested `paymentAllocations` select and attached matching allocations in memory from `allocationsForCalc`.
     - In `listProjectsForTenant`: removed the redundant nested `paymentAllocations` select from `prisma.invoice.findMany` and attached matching allocations in memory from the already-fetched `allocations` array.
   - **Measured impact:** `418.8 ms → 395.5 ms` median (**-23.3 ms, -5.6%**) even under `connection_limit=3`, while preserving exact `computeProjectFinancials` behavior.

3. **MEDIUM — Tenant & user cache-key isolation in TanStack Query hooks**
   - [use-invoices.ts](file:///d:/Projects/project/crm-simpluxe/web/shared/hooks/use-invoices.ts): Appended `user?.tenantId ?? "anon", user?.id ?? "anon"` to `useInvoices`, `useInvoiceDetails`, `useInvoiceSettings`, and `useInvoicePayments` keys.
   - [use-projects.ts](file:///d:/Projects/project/crm-simpluxe/web/shared/hooks/use-projects.ts): Appended `user?.tenantId ?? "anon", user?.id ?? "anon"` to all project query hooks while preserving existing `projectQueryKeys` prefixes for invalidation compatibility.
   - [use-customers.ts](file:///d:/Projects/project/crm-simpluxe/web/shared/hooks/crm/use-customers.ts): Appended `user?.tenantId ?? "anon", user?.id ?? "anon"` to `useCustomers`.
   - [use-companies.ts](file:///d:/Projects/project/crm-simpluxe/web/shared/hooks/crm/use-companies.ts): Appended `user?.tenantId ?? "anon", user?.id ?? "anon"` to `useCompanies`.

### Unrelated Working-Tree Modification Observed

- `web/features/pipeline/components/PipelineColumn.tsx` had pre-existing/concurrent styling edits (`surface` background and badge contrast classes). Left untouched.

### Database / Migration Requirements

- **No schema or migration changes required.** Current dev/demo tables hold 0–100 rows each (largest: `RolePermission` 100 rows, `TimelineEvent` 27 rows, `Deal` 11 rows), so adding speculative indexes based on `idx_scan = 0` on tiny tables was deliberately avoided.

---

## 5. Verification & Regression Results

| Check | Result |
|---|---|
| `npx prisma validate --schema=prisma/schema.prisma` | **PASS** |
| `npx tsc --noEmit` | **PASS** (`TSC_EXIT=0`) |
| `npm run lint` | **PASS** (`LINT_EXIT=0`) |
| `npx next build` | **PASS** (`BUILD_EXIT=0`) |
| `tests/regression/database-safety.spec.ts` (14 tests) | **PASS** |
| `tests/regression/phase-10-session-isolation.spec.ts` (5 tests) | **PASS** |
| `tests/regression/phase-11-browser-diagnostics.spec.ts` (3 tests) | **PASS** |
| `tests/regression/phase-5-code-splitting.spec.ts` (3 tests) | **PASS** |
| `tests/regression/phase-6-performance.spec.ts` (4 tests) | **PASS** |
| `tests/regression/phase-6a-analytics-accuracy.spec.ts` (8 tests) | **PASS** |
| `tests/regression/reports-query-conditions.spec.ts` (1 test) | **PASS** |
| Total targeted Playwright suite (Phase 1) | **38 passed (34.7s)** |
| `npm run test:isolated` + safety/analytics/report/skeleton suite (Phase 2) | **80 passed, 0 failed, 0 skipped (1.3m)** |

---

## 6. Phase 2 Final Verification, Region Audit & Remaining Bottleneck Resolution

**Phase 2 Date:** 2026-12-24  
**Raw benchmark artifact:** [phase-2-authenticated-local-raw.json](file:///d:/Projects/project/crm-simpluxe/docs/performance/phase-2-authenticated-local-raw.json)

### 6.1 Broken Isolated Test Resolved
- Fixed [super-admin-tenant-switch.spec.ts](file:///d:/Projects/project/crm-simpluxe/web/tests/super-admin/super-admin-tenant-switch.spec.ts):
  - Removed obsolete import of deleted `../../shared/lib/auth/super-admin-switch` without restoring dead code.
  - Preserved all tenant-context, `X-Tenant-Id` scoping, stale in-flight rejection, `TENANT_ACCESS_ERROR_EVENT`, and `ProtectedRoute` guard assertions.
  - Fixed mock browser storage helper so `window.localStorage` and `window.sessionStorage` mirror `globalThis` storage (matching `readSessionStorageWithFallback`).
  - Result: **7/7 passed** inside the full **80/80** isolated regression run.

### 6.2 Actual Deployment Region & Version Verification
- **Vercel project (`simpluxe_crm`):** `prj_cHrFO6XgD9v4zto4tYMAVwniwqir`
- **Project default region (`functionDefaultRegions`):** `["iad1"]`
- **Actual latest deployment (`dpl_7odwB1hYXnTfbKbpi898NNGTf1QF` / `crm.simpluxe.in`) `regions`:** **`["bom1"]`** (Mumbai — overridden by `web/vercel.json`)
- **Supabase database pooler:** `aws-0-ap-south-1.pooler.supabase.com:6543` (`ap-south-1`, Mumbai)
- **Live HTTP verification (`https://crm.simpluxe.in`):**
  - `/login`: `200`, `x-vercel-id: bom1::...`, `x-vercel-cache: PRERENDER`
  - `/api/auth/me` (unauthenticated, 3 probes): `401`, `576 ms` (first/cold), `306 ms`, `75 ms` (warm), `x-vercel-id: bom1::...`
- **Read-only DB RTT re-check (`scripts/benchmark-db-readonly.cjs`):** `671 ms` cold, `207–214 ms` warm (`210 ms` median), `17` active connections, `189` public indexes, `pg_stat_statements` installed.
- **Version delta recorded:** Live deployment `dpl_7odwB1hYXnTfbKbpi898NNGTf1QF` runs commit `0546eaa` and does **not** yet include the uncommitted local Phase 1 & Phase 2 optimizations. Live Demo timings are therefore not presented as direct post-optimization comparisons.

### 6.3 Remaining Measured Bottleneck Fixed (`/invoices` Over-Fetching)
- **Finding:** Authenticated profiling revealed `/invoices` fired **9 API requests** on initial load because `<CreateInvoiceModal>` and `<InvoiceDetailModal>` were mounted unconditionally even when closed, triggering 5 unneeded full-collection fetches (`invoice-settings`, `customers`, `companies`, `deals`, `quotations`) and eagerly loading their dynamic JS chunks.
- **Fix:** Conditionally mounted both modals in [page.tsx](file:///d:/Projects/project/crm-simpluxe/web/app/(dashboard)/invoices/page.tsx) only when open.
- **Measured improvement (local production build, isolated mock auth):**
  - API calls on `/invoices` initial load: **9 → 4 (-5 requests, -55.6%)**
  - JS transfer on `/invoices`: **680 KB → 628 KB (-52 KB, -7.6%)**

### 6.4 Authenticated Local Production Benchmark (All CRM Modules)

Measured with [benchmark-authenticated-ui.cjs](file:///d:/Projects/project/crm-simpluxe/web/scripts/benchmark-authenticated-ui.cjs) against the local production build (`127.0.0.1:3100`) using an isolated loopback mock Supabase auth server (`127.0.0.1:54321`) and representative synthetic datasets. `CLS` was measured via `layout-shift`, `LCP` via buffered `PerformanceObserver`. All modules had **0 duplicate API requests** and **0 layout shift (`CLS = 0`)**.

| Module | Local Cold Load | Local Warm Load | Cold LCP | Demo Load | API Calls (Cold) | Status |
|---|---:|---:|---:|---|---:|---|
| Dashboard (`/`) | 1,989 ms | 1,593 ms | 768 ms | Blocked (no Demo auth state) | 9 (0 dupes) | Verified (SQL optimized in P1) |
| Contacts (`/contacts`) | 1,567 ms | 1,312 ms | 688 ms | Blocked (no Demo auth state) | 5 (0 dupes) | Verified |
| Companies (`/companies`) | 1,946 ms | 1,331 ms | 1,144 ms | Blocked (no Demo auth state) | 4 (0 dupes) | Verified |
| Leads (`/leads`) | 1,595 ms | 1,275 ms | 784 ms | Blocked (no Demo auth state) | 4 (0 dupes) | Verified |
| Deals (`/deals`) | 1,262 ms | 1,017 ms | 436 ms | Blocked (no Demo auth state) | 3 (0 dupes) | Verified |
| Tasks (`/tasks`) | 1,489 ms | 1,274 ms | 640 ms | Blocked (no Demo auth state) | 5 (0 dupes) | Verified |
| Calendar (`/calendar`) | 1,414 ms | 1,262 ms | 604 ms | Blocked (no Demo auth state) | 4 (0 dupes) | Verified |
| Projects (`/projects`) | 1,388 ms | 1,133 ms | 560 ms | Blocked (no Demo auth state) | 3 (0 dupes) | Verified (SQL optimized in P1) |
| Project Details (`/projects/proj-1`) | 1,425 ms | 1,273 ms | 452 ms | Blocked (no Demo auth state) | 6 (0 dupes) | Verified (SQL optimized in P1) |
| Quotations (`/quotations`) | 1,443 ms | 1,257 ms | 520 ms | Blocked (no Demo auth state) | 4 (0 dupes) | Verified |
| Invoices (`/invoices`) | 1,429 ms | 1,264 ms | 596 ms | Blocked (no Demo auth state) | **4 (was 9, -55.6%)** | **Fixed & Verified** |
| Reports (`/reports`) | 1,890 ms | 1,677 ms | 1,064 ms | Blocked (no Demo auth state) | 4 (0 dupes) | Verified (SQL optimized in P1) |
| Settings (`/settings`) | 1,395 ms | 1,211 ms | 524 ms | Blocked (no Demo auth state) | 3 (0 dupes) | Verified |
| Demo Management | N/A | N/A | N/A | Blocked (no Demo auth state) | N/A | Audited |

*Note: Local cold/warm load values represent full browser navigation to `networkidle` plus settle wait with instant loopback API mocks, isolating React/Next.js rendering, bundle, and layout performance. They are distinct from the hosted PostgreSQL SQL micro-benchmarks in Section 2.*

### 6.5 Loading Experience & Route Skeletons
- Confirmed all **19/19** dashboard route `page.tsx` files have matching `loading.tsx` skeletons.
- All **14/14** `skeleton-loading.spec.ts` assertions passed across **desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`)**.

### 6.6 Full Phase 2 Verification Results

| Check | Result |
|---|---|
| `npx prisma validate --schema=prisma/schema.prisma` | **PASS** |
| `npx next build` (production Turbopack build) | **PASS** (`29/29` static pages generated) |
| `npx tsc --noEmit` | **PASS** |
| `npm run lint` | **PASS** |
| Full isolated Playwright suite (12 spec files: OAuth, bulk import, code splitting, perf, session isolation, browser diagnostics, super-admin tenant switch, DB safety, analytics accuracy, reports query conditions, skeleton loading) | **80 passed, 0 failed, 0 skipped (1.3m)** |

---

## 7. Remaining Limitations & Recommendations

1. **Hosted Demo authenticated benchmark:** `web/playwright/.auth/user.json` is not provisioned and the deployed Demo (`dpl_7odwB1hYXnTfbKbpi898NNGTf1QF`) runs commit `0546eaa`. Re-run authenticated Demo browser checks once these Phase 1 & Phase 2 optimizations are deployed to Demo with an authorized synthetic Demo session.
2. **Auth verification latency on mutations/cold cache:** `web/lib/server/auth-context.ts` intentionally falls back to live `supabase.auth.getUser()` when a JWT lacks a top-level `email_verified` claim. Keep this security invariant.
3. **Production DB index review at scale:** Once tables reach thousands of rows per tenant, re-run `pg_stat_statements` and `EXPLAIN (ANALYZE, BUFFERS)` before adding any speculative indexes.
4. **Bundle monitoring:** Largest local authenticated JS transfer is Dashboard (`769 KB` uncompressed loopback transfer) and Reports (`763 KB`) due to chart bundles, all lazy-loaded via `next/dynamic`. Monitor growth with `ANALYZE=true npm run build`.
