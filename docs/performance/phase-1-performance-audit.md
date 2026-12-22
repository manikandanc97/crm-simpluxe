# ClixPro CRM — Phase 1 production performance audit

**Audit date:** 2026-12-22  
**Scope:** repository inspection and existing local build artifacts only. No application source, database, deployment, or production data was changed.  
**Evidence standard:** a code pattern is a candidate for measurement, not a measured production bottleneck.

## 1. Executive summary

The checked-out application is a Next.js 16 App Router application with React 19, Next route handlers, Prisma, PostgreSQL, Supabase Auth, and TanStack Query. The repository does **not** contain a NestJS/Fastify backend or BullMQ worker. Vercel configuration specifies `hnd1`, but the actual production deployment, database region, and network path were not independently verified.

This phase establishes an architecture and code-review baseline. It does **not** establish a production latency or Core Web Vitals baseline: no authenticated production or staging browser session, production telemetry, read-only database access, or isolated load-test target was provided. All numerical performance results below are explicitly unavailable. No issue can honestly be called a verified production bottleneck yet.

The highest-value measurement candidates are project list assembly, encrypted list search, dashboard/report aggregations, and authentication request cost. Existing optimizations include dynamic imports, bounded list queries, parallel query groups, and TanStack Query defaults; preserve and test them before changing code.

## 2. Current architecture and inspection coverage

| Layer | Repository evidence | Status / limit |
|---|---|---|
| Frontend | `web/package.json`, `web/app/layout.tsx`, `web/app/(dashboard)/layout.tsx` | Next.js App Router, React 19; dashboard layout is a Client Component with auth, shell, realtime notifications, and modal providers. |
| API | `web/app/api/**/route.ts`; `web/lib/server/**` | Next route handlers with server helpers, rather than a separate NestJS/Fastify service. Controllers, guards, middleware equivalents are route handlers, `requireAuthContext`, and `proxy.ts`. |
| Database | `web/prisma/schema.prisma`, `web/lib/server/prisma.ts` | PostgreSQL via Prisma; `DATABASE_URL` and `DIRECT_URL` configured by environment. Actual pool mode, pool occupancy, DB region, and live schema are unverified. |
| Auth / tenant access | `web/lib/supabase/{server,proxy}.ts`, `web/lib/server/auth-context.ts`, `web/proxy.ts` | Supabase Auth and request-level tenant context. Tenant filters appear throughout inspected handlers. Live RLS policy state and execution cost are unverified. |
| Client cache | `web/app/providers.tsx` | TanStack Query defaults: `staleTime` 2 min, `gcTime` 10 min, window-focus refetch off, retry 1. Individual hook overrides, keys, invalidation, and request duplication require runtime traces. |
| Async / cache | `web/lib/server/auth/rate-limit.ts`, `.env.example` | Optional Upstash Redis REST configuration for distributed rate limiting. No BullMQ or worker package found in `web/package.json`; Redis availability in deployment unverified. |
| Hosting | `web/vercel.json`, `web/next.config.ts` | Vercel build configuration and `hnd1` region declared. Actual hosting, CDN, runtime placement, and database-to-API RTT unverified. |

Inspection included route/page inventory, API handlers, server services, Prisma schema, application providers, configuration, and prior performance regression tests. There are 100+ route handlers and 20+ page files; this was a static survey, not a line-by-line verification of every execution path.

### Previous optimizations

`web/next.config.ts` configures package import optimization and an optional bundle analyzer. Dashboard and report widgets, forms, settings panels, and other modules use `next/dynamic`. `web/app/providers.tsx` sets cache defaults and lazy-loads motion features. Several endpoints use `Promise.all` and bounded `take`/pagination. `web/tests/regression/phase-5-code-splitting.spec.ts` and `phase-6-performance.spec.ts` cover selected loading/auth regressions. These mechanisms are present; their production effectiveness has not been measured here.

## 3. Frontend performance baseline

| Metric | Initial / cold | Subsequent / warm | Measurement status |
|---|---:|---:|---|
| Production route JS (transferred, compressed, executed) | Unavailable | Unavailable | Existing `.next` output is a local artifact with no authenticated route trace or verified match to the current dirty tree. Its chunk lengths are not route download sizes. |
| Navigation, API count, waterfalls, re-renders | Unavailable | Unavailable | No authenticated production/staging browser trace. |
| LCP, FCP, INP, CLS, TBT | Unavailable | Unavailable | No field data or controlled Lighthouse run. |
| Desktop / mobile Lighthouse | Unavailable | Unavailable | No representative deployed test target. |

Server/Client boundary: root layout is a Server Component but wraps the app in the client `Providers`; dashboard layout and many dashboard pages use client state and hooks. That is an architectural observation, not proof of excess hydration. Geist is loaded through `next/font/google`. Recharts is used in dashboard/report components. Loading files exist for many major routes, while notifications has no route-specific `loading.tsx`. These are candidates for trace-based review of startup, perceived speed, and chart/table cost.

## 4. Backend performance baseline

Cold/warm endpoint p50/p95/p99, query count/duration, response bytes, event-loop delay, CPU, memory, and pool use: **unavailable**. No running instrumented target or safe test identity was available. The code has explicit tenant context and role checks on inspected protected routes. `web/lib/server/auth-context.ts` contains Supabase claim/user verification and database membership assembly; `web/proxy.ts` invokes session handling before route handlers. Any claim of duplicate auth work needs per-request spans, because caches and conditional branches may avoid it.

Dashboard/report services issue grouped parallel Prisma and raw SQL queries (`web/lib/server/insights/{dashboard,reports,analytics}.ts`). Parallelism is already present, so proposed changes must follow actual query timings and plans. `web/lib/server/prisma.ts` creates a Prisma client per production process; connection count and pooling behavior depend on deployment and connection URL, which were not inspected or disclosed.

## 5. Database performance baseline

Read-only live inspection was **not performed** because no approved read-only database session or telemetry channel was available. `pg_stat_statements` availability, frequent/slow query rankings, `EXPLAIN` plans, table sizes, sequential scans, existing live indexes, unused/duplicate indexes, locks, RLS overhead, connection saturation, and database region are **unavailable**. The Prisma schema includes tenant relationships and index declarations, but does not prove that production migrations or RLS policies match the checkout. No expensive diagnostic query or schema change was run.

For the next measurement session, capture sanitized `pg_stat_statements` aggregates where enabled, `pg_stat_activity`/pool metrics, catalog index definitions, and `EXPLAIN (FORMAT JSON)` without `ANALYZE` for representative parameterized queries. Use small time windows and avoid customer values in exported plans.

## 6. Module benchmark inventory

**All cells marked U are unavailable measurements**, not zero. Each row needs cold initial page load, warm navigation, browser API count, endpoint p50/p95, DB query count/duration, and response bytes from the same staging build and synthetic tenant. A missing route is recorded explicitly.

| Module / route | Initial | Warm | API count | API latency | DB count/time | Payload | Static observation / candidate |
|---|---|---|---|---|---|---|---|
| Dashboard `/` | U | U | U | U | U | U | Dynamic widgets; aggregation service. |
| Contacts `/contacts` | U | U | U | U | U | U | Dynamic import forms; inspect list/filter trace. |
| Companies `/companies` | U | U | U | U | U | U | Paginated API. |
| Leads `/leads`, `/my-leads` | U | U | U | U | U | U | Encrypted fields; list search candidate below. |
| Deals `/deals` | U | U | U | U | U | U | Pipeline board and bounded 500-deal endpoint. |
| Customers | U | U | U | U | U | U | API exists; no standalone `/customers` page found; appears within contacts UI. |
| Tasks `/tasks` | U | U | U | U | U | U | Board endpoint requests up to 1,000 tasks. |
| Meetings / Calendar `/calendar` | U | U | U | U | U | U | Meetings/calendar APIs; bounded 500-row reads. |
| Quotations `/quotations` | U | U | U | U | U | U | List and edit/PDF paths. |
| Invoices `/invoices` | U | U | U | U | U | U | List, payment, and PDF paths. |
| Employees | U | U | U | U | U | U | `/api/employees` exists; no standalone page found. |
| Roles / Departments | U | U | U | U | U | U | No standalone page found; inspect settings flows. |
| Reports / Analytics `/reports` | U | U | U | U | U | U | Dynamic widgets; multi-query aggregation. |
| Notifications `/notifications` | U | U | U | U | U | U | API and realtime subscription; page exists. |
| Support Tickets | U | U | U | U | U | U | No route or feature module found in this checkout. |
| Settings `/settings` | U | U | U | U | U | U | Dynamic settings panels. |
| AI Chat | U | U | U | U | U | U | No route or feature module found in this checkout. |
| Super Admin | U | U | U | U | U | U | Tests reference routes, but no page or API route found in checkout. |
| Projects `/projects` | U | U | U | U | U | U | Additional live module; list assembly candidate below. |

## 7. Evidence-backed code findings and prioritized measurement opportunities

**No verified performance bottleneck is ranked here.** Priorities are for *measurement and possible implementation after validation*; expected gains cannot be estimated responsibly without baseline timings and cardinalities.

| Priority to investigate | Exact location / function | Root-cause hypothesis and code evidence | Proposed action after measurement | Risk / isolation |
|---|---|---|---|---|
| P1 | `web/lib/server/crm/projects.ts`, project list query around lines 1306–1550 | Results are enriched and then sliced with `enriched.slice(skip, skip + limit)`; work may scale with all matching projects before pagination. Measure row count, query time, memory, and response latency at growing tenant sizes. | If confirmed, page IDs first, then fetch/enrich only page rows while preserving count, filters, and sort. Expected gain: **unknown**. | High correctness risk for filters and financial totals; every secondary query must retain tenant scope. |
| P1 | `web/app/api/crm/leads/route.ts`, `GET` | Fetches a page before decrypting/filtering `search`; search is applied after pagination while `total` is counted without that name filter. This is a verified functional query-order pattern; its performance impact is unmeasured. | Measure search hit rate and per-page decrypt CPU; design tenant-scoped searchable indexing compatible with encryption before changing behavior. Expected gain: **unknown**. | High privacy/tenant risk; never expose plaintext or cross-tenant search data. |
| P1 | `web/app/api/crm/customers/route.ts`, `GET` | One search branch fetches up to 250 customers, then filters and slices in memory. Measure cardinality, correctness beyond cap, decrypt CPU, and latency. | Evaluate safe tenant-scoped search strategy after evidence. Expected gain: **unknown**. | High privacy/tenant risk. |
| P1 | `web/lib/server/insights/dashboard.ts`, `getDashboardData`; `web/lib/server/insights/reports.ts`, `getReportsData` | Broad grouped SQL/Prisma aggregation. Already uses `Promise.all`; expensive queries or large intermediate sets remain possible. | Capture per-statement timing, row counts, plans, and API payload sizes before proposing SQL/cache changes. Expected gain: **unknown**. | Medium/high: financial correctness and permission-sensitive reports. |
| P2 | `web/lib/server/auth-context.ts`, `requireAuthContext`; `web/lib/supabase/proxy.ts`, `updateSession` | Auth checks occur in proxy and protected handlers; actual redundant network/DB cost is unknown. | Trace a single request with auth, membership, and DB spans; retain all security checks. Expected gain: **unknown**. | High: auth, RBAC, tenant isolation. |
| P2 | `web/app/api/crm/tasks/board/route.ts`, `GET`; `web/app/api/crm/pipeline/route.ts`, `GET`; `web/app/api/crm/meetings/route.ts`, `GET` | Fixed upper bounds of 1,000/500/500 rows respectively may grow payload and browser work. | Capture returned row count, bytes, render time, and representative tenant distribution. Expected gain: **unknown**. | Medium: board/calendar completeness and ordering. |
| P2 | `web/app/(dashboard)/layout.tsx`, `DashboardLayout`; `web/app/providers.tsx`, `Providers` | Client shell and providers load across dashboard routes; no route-level executed-JS or hydration trace yet. | Compare route chunk graph and React Profiler traces before moving boundaries. Expected gain: **unknown**. | Medium: auth hydration, realtime, modal behavior. |

Potential missing composite indexes, N+1 queries, cache misses, and connection saturation are **unverified** and must not be implemented from static inspection alone. P0 is unassigned because no measured critical incident was found. P3 remains unassigned pending traces.

## 8. Controlled measurement and load-test plan

1. Pin commit, build ID, region, Node runtime, and synthetic tenant cardinalities. Use the production build deployed to isolated staging. Record cache state, browser/device profile, and test identity.
2. Capture 5–10 cold and warm navigations per available module with browser network/HAR, Performance traces, React Profiler, request bytes, and desktop/mobile Lighthouse. Obtain field Web Vitals separately if available. Do not record tokens or customer payloads.
3. Add temporary **staging-only** request correlation and Prisma query timing through supported observability/configuration, then compare endpoint p50/p95/p99, SQL count/time, pool occupancy, CPU, memory, and event-loop delay. Keep tenant identifiers redacted in shared artifacts.
4. Run read-only database catalog/statistics inspection and safe plans for the queries shown to dominate actual latency. Confirm live indexes and RLS state before suggesting any database change.
5. In isolated staging with representative synthetic data, ramp virtual users **1, 5, 10, 25, 50, 100**, pausing after each level. Record p50/p95/p99, requests/sec, errors, CPU, memory, and DB connections; stop on sustained errors or resource saturation. Do not run this against production without explicit approval.

## 9. Phase-by-phase implementation plan

**Phase 2 (after approval):** complete the missing measurements and rank only validated issues by user impact, measured cost, and implementation risk. **Phase 3:** address one high-impact issue at a time with feature and tenant-isolation regression coverage; compare against the pinned baseline. **Phase 4:** deploy gradually, observe production Web Vitals/API/DB telemetry, and retain rollback artifacts. No optimization is authorized by this report.

## 10. Proposed acceptance criteria

Use the measured baseline from the same build/data profile. For each change, require no statistically meaningful regression in p95/p99 latency, browser Web Vitals, error rate, or DB connections on unaffected flows; require a repeatable improvement in the targeted metric across cold/warm runs. Confirm output, ordering, pagination, financial results, RBAC, RLS, and cross-tenant denial remain correct. Set numeric SLO targets only after representative production or staging baseline and business requirements are available.

## 11. Regression and rollback

Re-run relevant Playwright workflow and security tests, compare sanitized HAR/trace/query statistics, and verify tenant isolation with at least two synthetic tenants and roles. Keep optimizations in reviewable, reversible commits. Roll back the application deployment if latency, error rate, memory, connection use, or correctness regresses; database changes, if ever approved later, require a separately reviewed migration and rollback plan.

## 12. Blockers and limitations

- No authenticated production/staging URL, synthetic accounts, browser telemetry, APM, or database read-only session was supplied. Thus module timings, request counts, response sizes, Core Web Vitals, query plans, index use, RLS overhead, and concurrency results are unavailable.
- Existing `.next` artifacts cannot be attributed with confidence to the current worktree or a production deployment. A local chunk-size listing is not a route-level performance baseline.
- The shared worktree contains unrelated uncommitted application and migration changes. This audit changed only this report; a fresh pinned build is needed before benchmarking.
- Repo documentation may describe future or older functionality. The route inventory above reflects files present in this checkout, not a verified production feature inventory.
