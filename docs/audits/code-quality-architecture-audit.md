# Simpluxe CRM — Code Quality, Architecture, Maintainability & Cleanup Audit

**Date:** 2026-12-24  
**Scope:** `d:\Projects\project\crm-simpluxe` (`web/app`, `web/features`, `web/shared`, `web/lib`, `web/public`, configs, dependencies, and regression test suite)  
**Skills Applied:** Vercel React Best Practices, Vercel Composition Patterns, Next.js App Router 16, Prisma Multi-Tenant, CRM Design System  
**Safety Compliance:** No production database changes, no migrations, no customer record modifications, no dependency upgrades, no unrelated uncommitted changes overwritten, no weakened tests or disabled lint rules.

---

## Before and After Summary

| Metric | Before | After | Notes |
| --- | ---: | ---: | --- |
| Confirmed unused files (zero-reference) | 4 | 0 | Removed 4 confirmed dead files; 4 additional unimported files intentionally preserved (see below) |
| Unused / misclassified dependencies | 1 misclassified (`@types/qrcode`) | 1 (deferred) | Left `web/package.json` unchanged per `AGENTS.md` dependency-change authorization rule; recommended fix documented |
| Duplicate implementations (`unwrapResponse`) | 9 copies (~180 LOC) | 1 shared helper (`web/shared/lib/api/unwrap.ts`) | Consolidated across all 9 domain API modules |
| Circular dependencies | 0 | 0 | Verified across all `app/`, `features/`, `shared/`, `lib/`, `proxy.ts`, `instrumentation.ts`, `next.config.ts` |
| Explicit `any` occurrences (src) | 19 | 0 | Removed all 19 explicit `any` + their `eslint-disable` comments; also replaced `ReturnType<typeof JSON.parse>` in `shared/types/lead.ts` |
| Rules-of-Hooks `eslint-disable` (non-auth-guard) | 1 (`form-submit-button.tsx`) | 0 | Extracted `ConnectedFormSubmitButton` subcomponent |
| `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` | 0 | 0 | Clean baseline preserved |
| `console.log` / `console.debug` in src | 0 | 0 | Clean baseline preserved |
| TypeScript errors (`tsc --noEmit --incremental false`) | 0 | 0 | Verified exit code 0 |
| ESLint errors and warnings | 0 errors, 0 warnings (635 files) | 0 errors, 0 warnings (632 files) | Verified repo-wide exit code 0 |
| Prisma schema validation | Valid (exit 0) | Valid (exit 0) | `prisma validate --schema=prisma/schema.prisma` |
| Production build (`next build`) | Passed | Passed | Executed via `playwright.regression.config.ts` `webServer` |
| Regression test results (`playwright.regression.config.ts`) | 119 passed, 0 failed, 1 skipped (prior Phase 2 baseline) | 117 passed, 2 failed (pre-existing), 1 skipped | Both failures are pre-existing string-assertion mismatches against uncommitted CTE optimizations in `dashboard.ts` / `reports.ts` |

---

## 1. Architectural Assessment

The Simpluxe CRM codebase is already well-structured along feature-based lines:
- **Source footprint:** 572 source files (after cleanup) across `app/` (169), `features/` (198), `shared/` (160), and `lib/` (45), plus `public/.gitkeep`.
- **Module graph:** **0 circular dependencies** across the entire application graph.
- **Server/client boundaries:** Server-only database and auth logic is cleanly isolated under `web/lib/server/`.
- **State management:** Client queries consistently use TanStack Query with workspace/user cache-key isolation and session-epoch deduplication.
- **Logging hygiene:** **0** `console.log` / `console.debug` calls and **0** `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` suppressions in application source.
- **Preserved patterns:** Prior security, RLS, demo/prod routing (`db-context.ts`), business-logic integrity, and performance optimizations were preserved untouched.

### Architectural Weaknesses & Large-File Hotspots (Observed, Not Rewritten)

These files exceed 700 LOC and are candidates for future incremental splitting only when actively worked on:

| Lines | File | Note |
| ---: | --- | --- |
| 2,208 | `web/lib/server/crm/projects.ts` | Main project service (transactions, financials, lifecycle); well-tested — split only during a dedicated refactor |
| 1,428 | `web/features/quotations/components/QuoteForm.tsx` | Complex quotation editor with structured pricing and templates |
| 931 | `web/lib/server/insights/dashboard.ts` | Dashboard aggregations (contains uncommitted CTE performance edits) |
| 928 | `web/features/settings/components/DemoManagementSettings.tsx` | Demo administration UI |
| 802 | `web/lib/server/insights/reports.ts` | Reporting aggregations (contains uncommitted CTE performance edits) |
| 785 | `web/lib/server/auth-context.ts` | Auth context, single-query loader, and GET cache |
| 728 | `web/lib/shared/database-safety.mjs` | Safety guard module — keep cohesive and intact |
| 712 | `web/lib/server/demo/reset.ts` | Transactional demo reset |

---

## 2. Removed Files & Intentionally Preserved Unimported Files

### Removed (Confirmed Zero-Reference Dead Code)

| Removed File | Severity | Evidence |
| --- | --- | --- |
| `web/features/leads/components/LeadsSkeleton.tsx` | Low | 0 imports, 0 string references across `app/`, `features/`, `shared/`, `lib/`, `tests/`, `scripts/`, `docs/` |
| `web/shared/components/role/RoleModuleSkeleton.tsx` | Low | 0 references anywhere; empty parent directory `web/shared/components/role/` also removed |
| `web/shared/lib/api/sessions.api.ts` | Low | 0 references anywhere (backend API routes `/api/auth/sessions/*` and `/api/auth/security/activity` are preserved) |
| `web/shared/types/role.ts` | Low | 0 references anywhere |

### Intentionally Preserved (Unimported in App Graph, Kept for Safety or Tests)

| Preserved File | Reason |
| --- | --- |
| `web/lib/server/supabase-admin-key.ts` | Security guard helper (7 LOC) preventing elevated Supabase keys from falling back to public keys; preserved per Section 2 |
| `web/features/projects/components/ProjectActivityTab.tsx` | Directly inspected by `web/tests/regression/projects-phase4b2-payments.spec.ts:137` |
| `web/features/projects/components/ProjectDetailDialog.tsx` | Directly inspected by `web/tests/regression/phase5-financial-integration.spec.ts:45` |
| `web/features/dashboard/components/RecentCustomers.tsx` | Referenced in `web/docs/empty-state-audit.md` and string key `"recentCustomers"` in `features/auth/components/auth-provider.tsx` |

---

## 3. Dependency Audit

- **Production dependencies:** No unused runtime dependencies found. (`react-dom` is required by Next.js/React; `tw-animate-css` is imported via `@import "tw-animate-css";` in `web/app/globals.css:2`.)
- **Misclassified dependency (Deferred):** `@types/qrcode@^1.5.6` is listed under `dependencies` instead of `devDependencies` in `web/package.json`. All other `@types/*` packages (`@types/canvas-confetti`, `@types/node`, `@types/papaparse`, `@types/react`, `@types/react-dom`) are properly in `devDependencies`. Left unchanged to strictly respect `AGENTS.md` ("Changes to dependencies ... require their own task authorization").
- **Dev dependencies:** All dev dependencies (`@tailwindcss/postcss`, `@types/*`, `cross-env`, `dotenv-cli`, `tailwindcss`, `typescript`, Playwright, ESLint, Prisma) serve CLI, build, type-check, lint, or test tooling.

---

## 4. Consolidated Duplicate Code

| Severity | Finding | Consolidation |
| --- | --- | --- |
| Medium | `async function unwrapResponse<T>` was duplicated 9 times (~18–20 LOC each, ~180 LOC total) across `shared/lib/api/*.api.ts`, with 6 copies using untyped error casts and 3 using `axios.isAxiosError`. | Created [unwrap.ts](file:///d:/Projects/project/crm-simpluxe/web/shared/lib/api/unwrap.ts) using `axios.isAxiosError` for safe narrowing, and updated all 9 files (`companies`, `customers`, `dashboard`, `deals`, `leads`, `quotations`, `reports`, `settings`, `tasks`). Removed unused `axios` and `ApiResponseType` imports from those files. |

*Additional duplicate noted (Low, not modified):* `ensureArray` helper appears in both `dashboard.api.ts` and `reports.api.ts`.

---

## 5. Type Safety & React Hook Improvements

Eliminated **all 19 explicit `any` occurrences** and their `eslint-disable` comments across 8 files, plus 1 `ReturnType<typeof JSON.parse>` workaround and 1 conditional hook call:

| Severity | File | Change |
| --- | --- | --- |
| Medium | `web/shared/components/form-submit-button.tsx` | Replaced conditional `useFormState` behind `eslint-disable react-hooks/rules-of-hooks` with `ConnectedFormSubmitButton` subcomponent rendered only inside `FormContext` |
| Medium | `web/shared/lib/api/auth.ts` | Replaced 3 `catch (err: any)` blocks with `unknown` and explicit response narrowing |
| Medium | `web/features/contacts/hooks/use-contacts-data.ts` | Replaced 6 `any` usages (`raw`, mapped leads/customers, filters/reducers) with `LeadType` and `CustomerType` |
| Medium | `web/app/(dashboard)/contacts/page.tsx` | Removed 2 `as any` casts when passing discriminated `selectedContact.raw` to `ContactForm` |
| Low | `web/features/companies/components/CompanyForm.tsx` | Replaced `initialData?: any` with `CompanyFormInitialData` and narrowed `status` in `defaultValues` |
| Low | `web/features/deals/components/DealForm.tsx` | Replaced 4 `any` usages with `DealFormInitialData` and typed option-mapper parameters |
| Low | `web/features/reports/components/LeadSourceChart.tsx` | Typed `CustomLeadSourceTooltip` props with `LeadSourceTooltipProps` |
| Low | `web/features/settings/components/workspace/WorkspaceIdentityCard.tsx` | Replaced `workspace: any` with `Partial<WorkspaceDataType> \| null \| undefined` |
| Low | `web/features/settings/components/workspace/WorkspaceOverviewCard.tsx` | Replaced `workspace: any` with `Partial<WorkspaceDataType> \| null \| undefined` |
| Low | `web/shared/types/lead.ts` | Replaced `upcomingMeeting?: ReturnType<typeof JSON.parse>` with `Record<string, unknown> \| null` |

---

## 6. Changed Files

**Added:**
- `web/shared/lib/api/unwrap.ts`
- `docs/audits/code-quality-architecture-audit.md`

**Deleted:**
- `web/features/leads/components/LeadsSkeleton.tsx`
- `web/shared/components/role/RoleModuleSkeleton.tsx`
- `web/shared/lib/api/sessions.api.ts`
- `web/shared/types/role.ts`

**Modified:**
- `web/shared/lib/api/{companies,customers,dashboard,deals,leads,quotations,reports,settings,tasks}.api.ts`
- `web/shared/lib/api/auth.ts`
- `web/shared/components/form-submit-button.tsx`
- `web/shared/types/lead.ts`
- `web/app/(dashboard)/contacts/page.tsx`
- `web/features/contacts/hooks/use-contacts-data.ts`
- `web/features/companies/components/CompanyForm.tsx`
- `web/features/deals/components/DealForm.tsx`
- `web/features/reports/components/LeadSourceChart.tsx`
- `web/features/settings/components/workspace/{WorkspaceIdentityCard,WorkspaceOverviewCard}.tsx`

**Unrelated working-tree files preserved untouched:** All pre-existing uncommitted modifications from the performance optimization session (`dashboard.ts`, `reports.ts`, `projects.ts`, dashboard widgets/skeletons, `PipelineColumn.tsx`, `use-companies.ts`, `use-customers.ts`, `use-invoices.ts`, `use-projects.ts`, `super-admin-tenant-switch.spec.ts`).

---

## 7. Regression Verification

| Check | Result | Evidence |
| --- | --- | --- |
| Prisma schema validation | **Passed** | `npx prisma validate --schema=prisma/schema.prisma` — exit 0 |
| TypeScript check | **Passed** | `npx tsc --noEmit --incremental false` — exit 0 |
| ESLint (changed files + full repo) | **Passed** | 632 files, **0 errors, 0 warnings** — exit 0 |
| Production build | **Passed** | Executed inside `playwright.regression.config.ts` `webServer` |
| Isolated regression suite (`playwright.regression.config.ts`) | **117 passed, 2 failed, 1 skipped** | See pre-existing failures below |

### Pre-Existing & Environment-Blocked Tests (Not Caused by This Audit)

1. **`phase5-financial-integration.spec.ts:7`** (*dashboard collected revenue*) — **Pre-existing** from uncommitted performance edits in `web/lib/server/insights/dashboard.ts` (asserts literal `_sum: { amount: true }`, which was replaced by a single CTE `$queryRaw` query).
2. **`phase5-financial-integration.spec.ts:18`** (*reports revenue trend and target*) — **Pre-existing** from uncommitted performance edits in `web/lib/server/insights/reports.ts` (asserts literal `targetActualRevenue = toNumber(targetWindowAgg._sum.amount)`, which was replaced by the same CTE `$queryRaw` optimization).
3. **`projects-phase3-api.spec.ts`** (1 test) — **Skipped** (requires `RUN_LIVE_DB_TESTS=1` and isolated localhost PostgreSQL).
4. **`playwright.postgres.config.ts`** (10 tests) — **Environment-blocked** (no disposable localhost PostgreSQL runtime on this host).

---

## 8. Deferred Changes Requiring Approval

1. **Move `@types/qrcode` to `devDependencies`** in `web/package.json` (and sync `package-lock.json`).
2. **Update the 2 string-assertion tests** in `web/tests/regression/phase5-financial-integration.spec.ts` to match the uncommitted CTE `$queryRaw` optimization in `dashboard.ts` and `reports.ts`.
3. **Evaluate legacy project popup components** (`ProjectActivityTab.tsx`, `ProjectDetailDialog.tsx`) and `RecentCustomers.tsx`: either remove alongside updating their test/doc references, or confirm they remain intentionally kept.
4. **Refactor `auth-loading-screen.tsx:76`** (`try { useAuth() } catch {}`) by adding an explicit `useOptionalAuth()` hook when modifying auth loading behavior.
5. **Audit the 8 empty `catch {}` blocks** (`account-deleted/page.tsx`, `auth/callback/route.ts`, `use-contact-settings.ts`, `DashboardCelebration.tsx`, `api/client.ts`, `supabase/server.ts`, `next.config.ts`) to ensure intentional ignores are documented with brief inline comments.
