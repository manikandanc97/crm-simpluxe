# Simpluxe CRM — Agent Skills Audit, Upgrade & Verification Report

**Date:** 2026-12-24  
**Repository:** `d:\Projects\project\crm-simpluxe`  
**Canonical Skill Directory:** `.agents/skills/`  
**Lockfile:** `skills-lock.json` (version `2`)

---

## A. Before and After Summary

| Metric | Count | Details |
|---|---:|---|
| Existing active skills | 8 | 7 custom project-specific + 1 official upstream (`vercel-react-best-practices`) |
| Retained skills (`KEEP`) | 8 | All 7 custom skills + `vercel-react-best-practices` (already at upstream `HEAD`) |
| Updated skills (`UPDATE`) | 0 | `vercel-react-best-practices` already matched exact upstream `HEAD` (`18e8440`) |
| Replaced skills (`REPLACE`) | 0 | No existing skills were inferior or incompatible |
| Consolidated skills (`CONSOLIDATE`) | 0 | No duplicate/conflicting project-level skills existed |
| Removed skills (`REMOVE`) | 0 | No unused, unsafe, or obsolete project-level skills existed |
| Newly installed skills (`INSTALL`) | 6 | Official upstream skills from Vercel, Supabase, and OpenAI |
| **Final active skill count** | **14** | **7 custom project-specific + 7 pinned official upstream** |

---

## B. Individual Skill Assessment

| Skill | Previous Source | Identified Weakness | Selected Source | Action | Reason | Verification |
|---|---|---|---|---|---|---|
| `bulk-import-export` | Custom (project) | None — accurate library versions, security limits, formula neutralization, tenant checks | Custom (project) | **KEEP** | Tailored to Papa Parse 5.5.4, `read-excel-file` 9.3.28, `write-excel-file` 4.1.1, `fflate` 0.8.4 | Frontmatter OK, 4/4 links resolve |
| `crm-design-system` | Custom (project) | None — defers cleanly to `web/docs/design-system/README.md` | Custom (project) | **KEEP** | Preserves OKLCH tokens, canonical `CRMDialog`/`CRMDataTable`, and repo precedence rule | Frontmatter OK, 2/2 links resolve |
| `crm-security-auth` | Custom (project) | Lacks general OWASP JS/TS/Next.js/React checklists & formal threat modeling | Custom (project) | **KEEP** | Strong project-specific auth, OAuth, RBAC, super-admin MFA, CSP, and payment rules | Frontmatter OK, 5/5 links resolve |
| `forms-data-stack` | Custom (project) | None — matches RHF 7.75, Zod 4.6.7, TanStack Query 5.100.9, Zustand 5.0.13 | Custom (project) | **KEEP** | Encodes repo QueryClient, tenant-scoped keys, session resets, and URL filter rules | Frontmatter OK, 2/2 links resolve |
| `nextjs-app-router-16` | Custom (project) | None — points directly to `web/AGENTS.md` and bundled `next/dist/docs/` | Custom (project) | **KEEP** | Matches Next.js 16.5.1 bundled docs model (`next-best-practices` was retired upstream) | Frontmatter OK, 6/6 links resolve |
| `playwright-e2e-crm` | Custom (project) | None — matches `@playwright/test` 1.62.1 & `@axe-core/playwright` 4.12.1 | Custom (project) | **KEEP** | Encodes single-worker isolation, synthetic data rules, and opt-in PostgreSQL safety | Frontmatter OK, 2/2 links resolve |
| `prisma-multitenant` | Custom (project) | Lacks deeper PostgreSQL indexing, locking, EXPLAIN, and RLS tuning references | Custom (project) | **KEEP** | Matches **Prisma v6.19.3** (official `prisma/skills` targets v7 only — incompatible!) | Frontmatter OK, 4/4 links resolve |
| `vercel-react-best-practices` | `vercel-labs/agent-skills@18e8440` | None | `vercel-labs/agent-skills@18e8440f8e9eebe072fe1617bf19af957e942a97` | **KEEP** | Already pinned to verified current upstream `HEAD`; 70 rules across 8 categories | Exact SHA match, 75 files, 0 execs |
| `vercel-composition-patterns` | Not installed | Missing React 19 composition & compound-component architecture guidance | `vercel-labs/agent-skills@18e8440f8e9eebe072fe1617bf19af957e942a97` | **INSTALL** | First-party Vercel skill; covers avoiding boolean prop proliferation, compound components, React 19 APIs | 14 files, 0 execs, frontmatter OK |
| `web-design-guidelines` | Not installed | Missing standardized UI/a11y code review checklist | `vercel-labs/agent-skills@18e8440f8e9eebe072fe1617bf19af957e942a97` | **INSTALL** | First-party Vercel review skill; bundles offline `references/command.md` with terse `file:line` output; does not override design tokens | 2 files, 0 execs, 3/3 links resolve |
| `supabase` | Not installed | Missing upstream Supabase SSR/Auth/RLS/Storage/Realtime checklists & gotchas | `supabase/agent-skills@c9be0e931b7930f7d02126d04774d904c381e7d7` | **INSTALL** | First-party Supabase skill v0.1.2; catches `raw_user_meta_data` auth bugs, `auth.role()` deprecation, `security_invoker`, `WITH CHECK` | 4 files, 0 execs, 1/1 link resolves |
| `supabase-postgres-best-practices` | Not installed | Missing deep Postgres query, indexing, pooling, locking, and RLS perf guidance | `supabase/agent-skills@c9be0e931b7930f7d02126d04774d904c381e7d7` | **INSTALL** | First-party Supabase Postgres guide v1.1.1; 8 categories, 36 files | 36 files, 0 execs, frontmatter OK |
| `security-best-practices` | Not installed | Missing language/framework-specific OWASP security references for Next.js/React/TS | `openai/skills@49f948faa9258a0c61caceaf225e179651397431` | **INSTALL** | Official OpenAI curated skill; includes Next.js, React, and general web frontend security refs; respects project overrides | 13 files, 0 execs, frontmatter OK |
| `security-threat-model` | Not installed | Missing structured AppSec threat modeling workflow | `openai/skills@49f948faa9258a0c61caceaf225e179651397431` | **INSTALL** | Official OpenAI curated skill; triggers only on explicit threat-modeling requests (zero context bloat) | 5 files, 0 execs, frontmatter OK |

### Evaluated and Skipped Candidates

| Repository | Skill | Action | Reason |
|---|---|---|---|
| `vercel-labs/next-skills` | `next-best-practices` | **SKIP** | Retired upstream; README confirms Next.js 16.3+ delivers this via bundled `node_modules/next/dist/docs/` and auto-generated `AGENTS.md` |
| `shadcn-ui/ui` | `shadcn` | **SKIP** | Uses Claude Code-specific inline command syntax (`` !`npx shadcn@latest info --json` ``), enforces `FieldGroup`/`Empty` rules that conflict with Simpluxe CRM's canonical `web/docs/design-system/` & `CRMDialog`/`CRMDataTable` components, and has a 22KB `SKILL.md` |
| `prisma/skills` | `prisma-client-api` | **SKIP** | Targets **Prisma ORM v7.9.1** (`../generated/client`, `@prisma/adapter-pg`); Simpluxe CRM uses **Prisma v6.19.3** (`prisma-client-js`, `DATABASE_URL` / `DIRECT_URL`) |
| `prisma/skills` | `prisma-cli` | **SKIP** | Explicitly labeled "Prisma ORM 7 only"; incompatible with installed Prisma 6.19.3 |
| `microsoft/playwright-cli` | `playwright-cli` | **SKIP** | Covers the `playwright-cli` interactive binary (not installed); Simpluxe CRM uses `@playwright/test` 1.62.1 and `@axe-core/playwright` 4.12.1 (covered by `playwright-e2e-crm`) |
| `antfu/skills` | `vitest` | **SKIP** | Unused technology — `vitest` is not installed in `web/package.json` |

---

## C. Technology Coverage Matrix

| Technology | Selected Skill | Coverage | Source Quality | Compatibility |
|---|---|---|---|---|
| Next.js 16.5.1 | `nextjs-app-router-16` + bundled `web/node_modules/next/dist/docs/` | App Router, RSC, Server Actions, Route Handlers, caching, Proxy | Custom + Official Bundled Docs | Verified (16.5.1) |
| React 19.2.4 | `vercel-react-best-practices`, `vercel-composition-patterns` | Performance (70 rules), waterfalls, bundles, compound components, React 19 APIs | First-party (`vercel-labs`) | Verified (React 19) |
| TypeScript 5 | Covered by `web/tsconfig.json`, `security-best-practices` | Type safety & TS/JS security rules | Official docs + OpenAI curated | Verified |
| Tailwind CSS v4 | `crm-design-system` + `web/docs/design-system/` | Semantic OKLCH tokens, `@theme inline`, responsive layout | Custom project design system | Verified (v4) |
| shadcn/ui (`radix-nova`) | `crm-design-system` + `web/docs/design-system/` + official docs | Canonical shared components, accessibility, composition (no conflicting CLI skill) | Custom + Official Docs | Verified |
| Supabase (`@supabase/ssr` 0.12.4) | `supabase`, `crm-security-auth` | Auth, SSR cookies, Storage, RLS, Realtime, security checklist | First-party (`supabase`) + Custom | Verified |
| PostgreSQL | `supabase-postgres-best-practices`, `prisma-multitenant` | Indexing, query plans, pooling, locking, RLS perf & basics, transactions | First-party (`supabase`) + Custom | Verified |
| Prisma 6.19.3 | `prisma-multitenant` + Prisma v6 official docs | ORM queries, tenant-scoped transactions, pagination, schema/migrations | Custom + Official Docs (v6) | Verified (v6) |
| TanStack Query 5.100.9 | `forms-data-stack` + official v5 docs | Query keys, tenant scoping, mutations, invalidation, session resets | Custom + Official Docs | Verified |
| Zustand 5.0.13 | `forms-data-stack` + official docs | Shared client UI state boundaries & slice subscriptions | Custom + Official Docs | Verified |
| Zod 4.6.7 & RHF 7.75.0 | `forms-data-stack` + official docs | Shared schemas, resolver validation, error/pending UX | Custom + Official Docs | Verified |
| Upstash Redis REST | Official Upstash REST docs (no SDK dependency in `package.json`) | Lightweight `fetch()` REST helper in `web/lib/server/auth/rate-limit.ts` with in-memory fallback | Official Docs | Verified |
| API Architecture | `crm-security-auth`, `nextjs-app-router-16`, `forms-data-stack` | Validation, server auth, error handling, rate limiting | Custom | Verified |
| Application Security | `security-best-practices`, `security-threat-model`, `crm-security-auth` | OWASP checklists, IDOR, XSS, CSRF, threat modeling, CSP | OpenAI curated + Custom | Verified |
| Multi-Tenant Security | `crm-security-auth`, `prisma-multitenant`, `supabase` | Tenant isolation, RBAC, super-admin MFA, RLS defense-in-depth | Custom + First-party | Verified |
| Testing (Playwright) | `playwright-e2e-crm` | E2E, isolated mocks, regression, tenant switches, axe a11y | Custom | Verified (1.62.1) |
| Deployment (Vercel) | Official Vercel docs + `web/vercel.json` | Region `bom1`, `npm ci --include=dev`, env isolation | Official Docs | Verified |
| Performance & CWV | `vercel-react-best-practices`, `supabase-postgres-best-practices` | Frontend, SSR, bundle, database, caching | First-party | Verified |
| UI/UX & Accessibility | `crm-design-system`, `web-design-guidelines`, `playwright-e2e-crm` | Design consistency, responsive layout, a11y audit (`file:line`), axe | Custom + First-party | Verified |
| Code Architecture | `vercel-composition-patterns`, `vercel-react-best-practices` | Composition, maintainability, separation of concerns | First-party | Verified |
| Bulk CSV/XLSX Import/Export | `bulk-import-export` | Papa Parse, `read-excel-file`, `write-excel-file`, formula neutralization | Custom | Verified |

---

## D. Security Verification

### Reviewed Upstream Repositories & Exact Pinned Commits

| Repository | Maintainer | Verified Commit SHA | Installed Skills |
|---|---|---|---|
| `vercel-labs/agent-skills` | Vercel Labs | `18e8440f8e9eebe072fe1617bf19af957e942a97` | `vercel-react-best-practices`, `vercel-composition-patterns`, `web-design-guidelines` |
| `supabase/agent-skills` | Supabase | `c9be0e931b7930f7d02126d04774d904c381e7d7` | `supabase`, `supabase-postgres-best-practices` |
| `openai/skills` | OpenAI (`.curated`) | `49f948faa9258a0c61caceaf225e179651397431` | `security-best-practices`, `security-threat-model` |

### Security Scan Results

- **Executable scripts:** `0` across all 14 active skills (166 total files — pure Markdown, text, JSON, YAML).
- **Prompt injection / destructive commands scan:** `0` malicious matches. Only 2 benign matches in `security-best-practices/references/` (`javascript-general-web-frontend-security.md:514` and `javascript-typescript-react-web-frontend-security.md:518`) where OWASP guidance warns *not* to store tokens in `localStorage` because XSS can exfiltrate them.
- **Note on HSTS nuance:** `openai/skills/security-best-practices` generally cautions against recommending HSTS blindly; however, `web/next.config.ts` intentionally configures HSTS in production (`NODE_ENV === 'production'`). Per the skill's `# Overrides` section, project configuration remains authoritative.
- **Rejected/skipped skills:** `prisma-cli` & `prisma-client-api` (Prisma v7 incompatibility), `shadcn` (Claude-specific shell interpolation + conflicting design rules), `playwright-cli` (CLI binary not used), `vitest` (unused), `next-best-practices` (retired upstream).
- **Remaining security concerns:** None within the installed skill collection.

---

## E. Agent Discovery Verification

| Verification | Codex | Antigravity | Antigravity CLI |
|---|---|---|---|
| Skill discovery | **Path verified, live CLI unverified** (`codex` binary not on `PATH`) | **Supported & verified layout** (`.agents/skills/` canonical) | **Path verified, live CLI unverified** (`agy` binary not on `PATH`) |
| Shared path resolution | Single canonical `.agents/skills/` (no duplicate dirs) | Single canonical `.agents/skills/` (no duplicate dirs) | Single canonical `.agents/skills/` (no duplicate dirs) |
| Skill activation | **Unverified** (CLI unavailable) | All 14 `SKILL.md` have valid YAML `name` & concise `description` | **Unverified** (CLI unavailable) |
| Reference accessibility | All relative links verified (`0` broken links) | All relative links verified (`0` broken links) | All relative links verified (`0` broken links) |

> **Note:** User-global skill directories (`~/.agents/skills`, `~/.codex/skills`, `~/.gemini/config/skills`) were inspected read-only and were **not modified**.

---

## F. Final Integrity Checks

- **Duplicate and conflict verification:** **PASS** — Only one `skills` directory exists in the repository (`d:\Projects\project\crm-simpluxe\.agents\skills`). Zero symlinks or duplicate physical copies.
- **Lockfile consistency:** **PASS** — `skills-lock.json` (version `2`) cleanly records all 7 official upstream skills with exact commit SHAs and SHA-256 `computedHash` values (formatted with 2-space indentation).
- **Existing custom skill preservation:** **PASS** — All 7 custom project-specific skills remain completely intact and unmodified.
- **Context efficiency assessment:** **PASS** — Lean 14-skill ecosystem with progressive disclosure (`rules/` and `references/` loaded on demand) and explicit trigger scoping on `security-best-practices` and `security-threat-model`.
- **Application source code unchanged:** **PASS** — Only `skills-lock.json`, 6 new directories under `.agents/skills/`, and this report (`docs/agent-skills-audit-report.md`) were added/modified. Pre-existing uncommitted changes in `web/` were preserved untouched.
- **Application dependencies unchanged:** **PASS** — `web/package.json` and `web/package-lock.json` were not touched by this task.
- **Database and environment configuration unchanged:** **PASS** — No schema, migration, RLS, secret, or `.env*` files were modified.
- **Unresolved gaps / blocked checks:** Live CLI discovery/activation tests for `codex` and `agy` could not be executed because neither binary is installed on `PATH` in this environment.
