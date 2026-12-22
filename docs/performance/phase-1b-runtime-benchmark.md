# ClixPro CRM — Phase 1B runtime benchmark

**Date:** 2026-12-22. **Build:** Next.js 16.5.1 production build from the current, uncommitted local worktree. **Scope:** read-only probes; no application source, schema, indexes, policies, or customer records changed.

## Executive summary

Measured: five local production Chromium loads of `/login`, 10 unauthenticated local API calls per selected endpoint, and five read-only database `SELECT 1` round trips. The saved Playwright browser state redirects protected pages to `/login`; authenticated CRM and staging concurrency results therefore remain pending a valid synthetic test identity and confirmation of an isolated staging target. These measurements must not be presented as production or authenticated CRM latency.

No performance bottleneck has been verified. The largest measured difference is expected cold browser resource transfer versus warm browser cache reuse. The first database probe includes connection initialization and is slower than subsequent probes, but the sample is too small to attribute the difference to any particular service.

## Environment and methodology

| Item | Observed configuration / result |
|---|---|
| Local development | `http://127.0.0.1:3000/login` returned 200; not used for benchmark numbers. |
| Local production | Fresh `next build` succeeded, then `next start -p 3100`; Chromium headless, 1440×900 viewport, Windows host. |
| Backend | Next.js route handlers in same application. No NestJS API process or package in this checkout. |
| Database | `.env.local` points to Supabase PostgreSQL pooler in `ap-south-1`, ports 6543/5432; Supabase Auth URL configured. Values and credentials withheld. |
| Redis | Upstash variables appear in examples; none were found in `.env.local`. Runtime Redis availability unverified. |
| Deployment | `web/vercel.json` declares Vercel region `hnd1`; deployed URL and actual runtime placement unverified. |
| Browser state | `web/playwright/.auth/user.json` exists, but `/contacts` ended at `/login`; unusable for authenticated measurement. |
| Build caveat | `npm run build` failed during Prisma engine rename (`EPERM`, likely file lock from concurrent Node process). Direct `next build` succeeded using the existing generated Prisma client. The worktree had unrelated uncommitted changes. |

Browser probe script: `web/scripts/benchmark-runtime.cjs`. Five serial full navigations in one Chromium context for `/login`, with browser resource cache retained after the first run. Timing is Navigation/Paint API time from each navigation. The script waits 1.2 seconds after load to observe requests; its `elapsedMs` includes that deliberate wait and **is not** page load time. Raw non-sensitive measurements: `docs/performance/phase-1b-local-raw.json`. LCP needs a pre-navigation PerformanceObserver; the current probe did not capture it. CLS observed over the short post-load window only. No user interaction was generated, so INP is unavailable.

## Frontend results — local production build only

| Route / sample | DOM content loaded | Load event | FCP | Navigation transfer | JS resource transfer | JS requests | API requests |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/login`, first of 5 | 296 ms | 406 ms | 328 ms | 4,393 B | 370,479 B | 21 | 0 |
| `/login`, warm median of 4 | 28 ms | 50 ms | 56 ms | 300 B | 0 B (browser cache) | 21 | 0 |

Across all five `/login` runs: median DOM content loaded **28 ms**, load **52 ms**, FCP **56 ms**, observed CLS **0**. Browser cache accounts for zero reported warm resource transfer; it does not mean zero JavaScript execution or zero downloaded bytes in other browser/network conditions. `transferSize` is browser-reported wire transfer and may omit cross-origin or service-worker detail. The first run is only one cold sample, so no cold percentile is reported. LCP, TBT, INP, React render cost, browser CPU/memory, mobile Lighthouse, and field Web Vitals: **unavailable**. This is a localhost result and excludes real deployment latency.

`/register` and `/forgot-password` probes both ended at `/login`; their numbers were excluded from route baselines. Protected `/contacts` likewise redirected to `/login` with the saved state. No authenticated navigation or network waterfall was valid.

## API results — unauthenticated local production only

Ten sequential GETs per route, Node `fetch` from the same machine. Each returned HTTP 401 with a 40-byte response. Durations include local HTTP transport and response body read. Percentiles use nearest-rank order statistics; with n=10, p95 and p99 equal the maximum and are not stable tail estimates.

| Endpoint | First | Warm median (9) | p50 (10) | p95 / p99 (10) | Errors / status |
|---|---:|---:|---:|---:|---|
| `/api/auth/me` | 93 ms | 6 ms | 6 ms | 93 / 93 ms | 10/10 expected 401 |
| `/api/crm/dashboard` | 5 ms | 4 ms | 4 ms | 5 / 5 ms | 10/10 expected 401 |
| `/api/crm/companies` | 4 ms | 4 ms | 4 ms | 17 / 17 ms | 10/10 expected 401 |

These calls exercise rejection paths only. They do **not** measure dashboard or companies query execution, authenticated authorization, database time, or payload size. Treating expected 401s as service errors would misstate the result. Cold start cannot be inferred from the first call, because the server was already running.

## Database results — configured hosted database, read-only

`web/scripts/benchmark-db-readonly.cjs` used the configured Prisma connection to issue five sequential `SELECT 1` calls and three bounded catalog/count queries. It printed aggregate values only. First query: **628 ms**; four warm calls: **202, 205, 206, 212 ms** (median **206 ms**). This is application-to-PostgreSQL round-trip plus Prisma/connection work, not SQL execution time alone. The first call includes client connection setup. There were **15** connections to the current database at the snapshot and **184** indexes in the `public` schema. `pg_stat_statements` extension is installed. These snapshot counts do not show saturation or unused indexes.

Query execution time, connection acquisition time separated from network RTT, per-request round trips, pool utilization, statement rankings, table sizes, RLS overhead, and query plans: **unavailable** from these probes. The host name suggests an `ap-south-1` pooler; actual database placement and the production API-to-DB path still require platform verification.

### Safe SQL for Supabase SQL Editor

Run these independently in the intended environment. They are read-only and return aggregate metadata, not customer rows. Do not export query text or user identifiers from `pg_stat_statements`.

```sql
-- Availability and snapshot age
SELECT extname FROM pg_extension WHERE extname = 'pg_stat_statements';
SELECT stats_reset FROM pg_stat_database WHERE datname = current_database();

-- Connection counts by state; one snapshot, not pool capacity
SELECT state, count(*) AS connections
FROM pg_stat_activity WHERE datname = current_database()
GROUP BY state ORDER BY connections DESC;

-- Highest total execution time, without query text
SELECT queryid, calls, round(total_exec_time::numeric, 1) AS total_ms,
       round(mean_exec_time::numeric, 2) AS mean_ms,
       rows
FROM pg_stat_statements
ORDER BY total_exec_time DESC LIMIT 20;

-- Table scans and estimated live rows
SELECT relname, n_live_tup, seq_scan, idx_scan
FROM pg_stat_user_tables
ORDER BY n_live_tup DESC LIMIT 30;

-- Index usage; cumulative statistics are not proof an index is unused
SELECT schemaname, relname, indexrelname, idx_scan, idx_tup_read
FROM pg_stat_user_indexes
ORDER BY idx_scan ASC LIMIT 30;

-- RLS policy inventory; no policy evaluation or data access
SELECT schemaname, tablename, policyname, cmd
FROM pg_policies WHERE schemaname = 'public'
ORDER BY tablename, policyname;
```

For a suspected query, use `EXPLAIN (FORMAT JSON) SELECT ...` with representative synthetic parameters and no `ANALYZE` in production. Compare with staging `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` only after checking that the query is bounded and safe.

## Module-by-module status

`U` means no valid authenticated measurement. All listed modules require five or more cold/warm browser samples and sufficient endpoint samples for stable percentiles on a synthetic tenant.

| Module | Page/API status | Initial | Warm navigation | API count/latency | DB/query/payload |
|---|---|---|---|---|---|
| Dashboard | Route/API exists | U | U | U | U |
| Contacts / Customers | Page and customer API exist | U | U | U | U |
| Companies | Page/API exists; rejection path measured above | U | U | U | U |
| Leads / My Leads | Pages/API exist | U | U | U | U |
| Deals / Pipeline | Page/API exists | U | U | U | U |
| Tasks | Page/API exists | U | U | U | U |
| Meetings / Calendar | Page/API exists | U | U | U | U |
| Quotations | Page/API exists | U | U | U | U |
| Invoices | Page/API exists | U | U | U | U |
| Employees / Roles | Employee API exists; settings-related roles | U | U | U | U |
| Reports / Analytics | Page/APIs exist | U | U | U | U |
| Notifications | Page/API exists | U | U | U | U |
| Settings | Page/APIs exist | U | U | U | U |
| Projects | Page/API exists | U | U | U | U |
| Support Tickets / AI Chat / Super Admin | No matching route in this checkout | Not applicable | Not applicable | Not applicable | Not applicable |

## Concurrency, production comparison, and verified bottlenecks

No 1/5/10/25-user load test was run: the local application connects to a hosted Supabase database, and no isolated staging target or synthetic tenant was confirmed. No deployed frontend/API URL was supplied. Thus there is no local-versus-deployed or cold-versus-warm authenticated comparison. The worktree contains static code candidates documented in Phase 1, but **none is verified as a runtime bottleneck** by this Phase 1B sample. No optimization priority or expected speedup can be justified yet.

## Exact prerequisites to complete Phase 1B

1. A valid synthetic CRM account/session (securely provisioned Playwright storage state or test credentials via approved secret mechanism), with roles that can open reports and settings. The existing state currently redirects to `/login`.
2. An isolated staging URL or explicit confirmation that a local production server may use a dedicated synthetic staging database. Confirm which target is authorized for 1, 5, 10, and 25 concurrent users.
3. The deployed URL if lightweight production comparison is desired. No production load test will be run without explicit approval.

After those prerequisites arrive, run the same pinned build with sanitized HAR and browser Web Vitals, collect 5+ cold/warm samples per module and 30+ endpoint samples for useful p95/p99 estimates, then append the results here. Stop before Phase 2 implementation.
