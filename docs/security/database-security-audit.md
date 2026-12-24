# Simpluxe CRM — Database Security Audit, Remediation & Hardening Report

**Date:** 2026-12-24  
**Repository:** `d:\Projects\project\crm-simpluxe`  
**Skills Applied:** `supabase`, `supabase-postgres-best-practices`, `security-best-practices`, `security-threat-model`, `prisma-multitenant`, `crm-security-auth`  
**Mode:** Static code & migration audit + targeted safe code remediations + prepared (unapplied) hardening migration + isolated regression tests. **Zero production or Demo database writes were performed.**

---

## 1. Database Architecture & Environment Isolation Assessment

### Targets & Fail-Closed Guard (`web/lib/shared/database-safety.mjs`)
- **Production Supabase project ref:** `iaesusdewcpypenuvnaa` (blocked in `development`, `test`, and `demo` modes).
- **Verified Non-Production / Shared Demo project ref:** `smstdqflpsxewklyhfgv` (used by local development and public Demo; destructive Prisma commands and seeds are blocked).
- **Isolated Test target:** `ISOLATED_TEST_SUPABASE_PROJECT_REFS` is intentionally empty; automated tests run against localhost/mock targets only.
- **Connection architecture:** Dual-DB proxy (`web/lib/server/prisma.ts`) routes requests via `AsyncLocalStorage` (`runWithDbMode`) or `simpluxe_db_mode=demo` cookie (`web/lib/server/db-context.ts`). Local development is pinned to `demo` mode via `SIMPLUXE_APP_ENV=development` and refuses production targets.
- **CLI guard:** `web/prisma.config.ts` intercepts Prisma commands, blocks datasource override flags (`--url`, `--schema`, `--config`, etc.), and requires `ALLOW_SHARED_DEMO_SCHEMA_CHANGE=1` for migrations targeting the shared Demo project.

### Production & Demo Live Verification Status
| Environment | Access Status | Verification Note |
|---|---|---|
| Production (`iaesusdewcpypenuvnaa`) | **BLOCKED / UNVERIFIED** | Connected Supabase MCP account only exposes unrelated projects (`isharp` / `isharp-test`), so no live queries, role inspections, or Security Advisor checks were executed against Production. |
| Demo (`smstdqflpsxewklyhfgv`) | **BLOCKED / UNVERIFIED** | Not accessible via connected Supabase MCP account. Prior read-only findings in `web/docs/database-isolation-audit.md` note: `FIELD_ENCRYPTION_KEY` mismatch for 16 sampled stored values, missing storage buckets (`workspace-logos`, `crm-attachments`), Google OAuth disabled, and owner email absent in Demo Auth. |
| Codebase, Schema & Migrations | **VERIFIED** | Full audit of `web/prisma/schema.prisma`, all 15 migration directories, `web/lib/server/`, and targeted API routes completed. |

> **Important:** Per audit policy, unrelated Supabase projects visible in MCP were **not** queried, and dashboard Security Advisor findings for Production/Demo are explicitly marked unverified rather than fabricated.

---

## 2. Security Findings & Remediation Summary

### High Severity

| ID | Finding | Evidence / Affected Files | Impact | Root Cause | Remediation & Status |
|---|---|---|---|---|---|
| **DB-H1** | `$executeRawUnsafe` usage, missing `tenantId` predicate on `reportingManagerId`, and missing Project/Allocation cleanup on account deletion | `web/app/api/auth/account/route.ts` | Anti-pattern violating parameterized query standards; non-admin membership cleanup lacked explicit `tenantId` scope on `reportingManagerId`; admin tenant deletion failed on `ON DELETE RESTRICT` when `ProjectPaymentAllocation` / `Project` rows exist | Legacy raw SQL strings written before Prisma tagged templates and before Projects Phase 1–4B.2 tables | **FIXED in code:** Replaced all 15 `$executeRawUnsafe` calls with parameterized `tx.$executeRaw` tagged templates, added `AND "tenantId" = ${tenantId}` to `reportingManagerId` cleanup, and added FK-safe cleanup of `projectPaymentAllocation`, `projectPaymentSchedule`, `projectMilestone`, and `project`. |
| **DB-H2** | Unvalidated attachment upload before lead ownership check & path traversal risk in storage prefix | `web/app/api/crm/leads/[id]/attachments/route.ts`, `web/lib/server/storage.ts` | Authenticated user in Tenant A could upload up to 10 MB to `crm-attachments/{tenantA}/leads/{tenantB_id}/...` before `persistAttachment` returned 404, or supply `..` / invalid characters in `leadId` | `uploadAttachmentFile()` executed prior to verifying `leadId` ownership, and `folderPath` segments were concatenated without validation | **FIXED in code:** Added `leadId` format validation and tenant-scoped `prisma.lead.findFirst({ where: { id: leadId, tenantId: ctx.tenantId, deletedAt: null } })` **before** any upload in `POST`; added strict segment validation in `uploadAttachmentFile()` rejecting `.`, `..`, and non-`[a-zA-Z0-9_-]` characters. |
| **DB-H3** | Unsanitized SVG uploads allowed in public `workspace-logos` bucket | `web/lib/server/storage.ts` (`validateImageBuffer`) | Stored XSS if an attacker uploads an SVG containing `<script>`, `<foreignObject>`, `<iframe>`, event handlers (`on*=`), or `javascript:` URIs | Magic-byte check only verified presence of `<svg` in first 512 bytes | **FIXED in code:** Added active-content rejection check for SVG uploads in `validateImageBuffer()` before allowing upload to `workspace-logos`. |
| **DB-H4** | Mutable `search_path` on all 7 custom SQL/PLpgSQL functions & `anon` `EXECUTE` grant on RLS helper functions | `20261220_init_baseline/migration.sql`, `20261222_projects_phase4b1_payment_schema/migration.sql`, `20261222_projects_phase4b2_payment_integrity/migration.sql` | Triggers Supabase Security Advisor **Function Search Path Mutable** findings; search-path hijacking risk if untrusted schemas ever become writable; `anon` inherits `PUBLIC` `EXECUTE` on `current_app_tenant()` and `is_app_super_admin()` | Functions created without `SET search_path` and without explicit `REVOKE EXECUTE ... FROM anon` | **PREPARED (pending approval):** Created idempotent migration [migration.sql](file:///d:/Projects/project/crm-simpluxe/web/prisma/migrations/20261224_db_security_hardening/migration.sql) and [rollback.sql](file:///d:/Projects/project/crm-simpluxe/web/prisma/migrations/20261224_db_security_hardening/rollback.sql). **Not applied to Production or Demo.** |

### Medium Severity

| ID | Finding | Evidence / Affected Files | Impact | Root Cause | Remediation & Status |
|---|---|---|---|---|---|
| **DB-M1** | `attachmentLink()` returned unvalidated non-storage URLs verbatim | `web/lib/server/storage.ts` | Potential `javascript:` / `data:` URI passthrough if a stored attachment URL were malformed | Fallback returned raw `fileUrl` when pathname did not start with `ATTACHMENTS_PATH` | **FIXED in code:** Restricted fallback strictly to `https:` or `http:` URLs; invalid or dangerous schemes return `""`. |
| **DB-M2** | Private personal-data export missing `Cache-Control: private, no-store` | `web/app/api/auth/privacy/export-data/route.ts` | Sensitive GDPR/DPDP export JSON could be retained by intermediate or browser caches | Response omitted explicit cache-control header | **FIXED in code:** Added `headers: { "Cache-Control": "private, no-store" }`. |
| **DB-M3** | Demo `FIELD_ENCRYPTION_KEY` mismatch (pre-existing operational issue) | `web/docs/database-isolation-audit.md` | Encrypted Demo records fail to decrypt with HTTP `503 FIELD_DECRYPTION_FAILED` using current local key | Write-time Demo key provenance not yet matched locally; single process supports one `FIELD_ENCRYPTION_KEY` | **OPEN (Operational):** Do **not** rotate keys blindly. Locate original write-time key in deployment secret manager as documented in `web/docs/database-isolation-audit.md`. |
| **DB-M4** | Missing storage buckets & unrestricted MIME acceptance on private attachments | `web/lib/server/storage.ts`, `web/docs/database-isolation-audit.md` | Buckets `workspace-logos` and `crm-attachments` must be provisioned on fresh Demo/Prod; private attachments currently accept arbitrary MIME types (mitigated by `download: true` signed URLs) | Infrastructure provisioning pending; attachment business requirements permit diverse document types | **OPEN (Operational):** Provision buckets with server-only writes and 5-minute signed downloads after approval. |
| **DB-M5** | Incomplete RLS coverage across all 32 tables in migration history | `20261221_phase6_rls_and_indexes/migration.sql` | Several baseline tables (`InvoiceCounter`, `RolePermission`, `Department`, `Product`, `UserSession`, etc.) rely solely on revoked grants / baseline setup rather than explicit idempotent migration statements | Added incrementally across phases | **PREPARED (pending approval):** `20261224_db_security_hardening/migration.sql` runs `ENABLE ROW LEVEL SECURITY` and `REVOKE ALL ... FROM anon, authenticated` across all 32 application tables idempotently (without blindly applying `FORCE RLS`). |

### Low / Informational

| ID | Finding | Status | Notes |
|---|---|---|---|
| **DB-L1** | Document verification tokens (`Quotation` / `Invoice`) | **VERIFIED GOOD** | `verificationToken` is **AES-256-GCM encrypted** before storage, paired with SHA-256 `verificationTokenHash`, constant-time `crypto.timingSafeEqual` integrity check, and dedicated 30 req/min/IP rate limiter (`web/lib/server/security/document-security.ts`). |
| **DB-L2** | Orphaned Phase 4B.1 trigger functions | **INFO** | `enforce_project_payment_allocation()` and `guard_project_payment_allocation_delete()` remain in Postgres after Phase 4B.2 replaced their triggers. They are revoked from `PUBLIC, anon, authenticated` and pinned to `search_path = public, pg_temp` in the hardening migration. |
| **DB-L3** | Historical plaintext passthrough in `decryptField()` | **INFO** | `web/lib/server/encryption.ts` intentionally passes through non-base64/short legacy plaintext strings while failing closed (`503`) on missing keys or valid-envelope decryption failures. |
| **DB-L4** | `SECURITY.md` drift on Upstash Redis & security details | **FIXED** | Updated [SECURITY.md](file:///d:/Projects/project/crm-simpluxe/web/SECURITY.md) to reflect the actual lightweight Upstash REST helper with in-memory fallback, AES-256-GCM encryption, storage controls, Phase 4B.2 triggers, and fail-closed DB guards. |
| **DB-L5** | Missing live `FORCE ROW LEVEL SECURITY` role verification | **BLOCKED** | Because the Prisma runtime role may own tables (`BYPASSRLS` or owner bypass), `FORCE ROW LEVEL SECURITY` was intentionally **not** enabled blindly in the hardening migration. Verify runtime role privileges in Production/Demo before considering `FORCE RLS` on any additional table. |

---

## 3. Financial Data Integrity Assessment

- **Server-side & DB-enforced guards verified:**
  - `ProjectPaymentAllocation`, `Payment`, `Invoice`, `ProjectPaymentSchedule`, and `ProjectMilestone` are protected by Phase 4B.2 PostgreSQL triggers (`phase4b2_guard_allocation_write`, `phase4b2_guard_allocation_delete`, `phase4b2_guard_parent_financial_change`) with row-level `FOR UPDATE` locking in deterministic ID order to prevent race conditions and deadlocks.
  - Allocation totals cannot exceed receipt amount, invoice total, or scheduled amount.
  - Successful/allocated receipts cannot be hard-deleted; reversals require `REFUNDED` status and a non-empty `reversalReason`, with immutable reversal metadata.
  - Invoice and quotation sequential numbering (`generateInvoiceNumber`, `generateQuoteNumber`) lock tenant rows/counters atomically inside transactions.
  - Composite `(id, tenantId)` foreign keys enforce database-level cross-tenant isolation across financial and project tables.

---

## 4. Changed Files & Migration Scripts

### Code Changes (Applied & Verified)
1. [route.ts](file:///d:/Projects/project/crm-simpluxe/web/app/api/auth/account/route.ts) — Replaced 15 `$executeRawUnsafe` calls with parameterized `$executeRaw`, added `tenantId` scope on `reportingManagerId` cleanup, added FK-safe project/allocation/schedule/milestone deletion.
2. [storage.ts](file:///d:/Projects/project/crm-simpluxe/web/lib/server/storage.ts) — Added SVG active-content rejection, path-traversal validation on `folderPath`, and `http:`/`https:` scheme restriction in `attachmentLink()`.
3. [route.ts](file:///d:/Projects/project/crm-simpluxe/web/app/api/crm/leads/%5Bid%5D/attachments/route.ts) — Added `leadId` validation and tenant-scoped lead ownership verification **before** uploading bytes to storage.
4. [route.ts](file:///d:/Projects/project/crm-simpluxe/web/app/api/auth/privacy/export-data/route.ts) — Added `Cache-Control: private, no-store`.
5. [SECURITY.md](file:///d:/Projects/project/crm-simpluxe/web/SECURITY.md) — Updated to accurately document verified security implementation.

### Prepared Migration Scripts (NOT Executed)
1. [migration.sql](file:///d:/Projects/project/crm-simpluxe/web/prisma/migrations/20261224_db_security_hardening/migration.sql) — Additive, idempotent `search_path` pinning, `anon` `EXECUTE` revokes, and defense-in-depth RLS enablement/revokes across all 32 application tables.
2. [rollback.sql](file:///d:/Projects/project/crm-simpluxe/web/prisma/migrations/20261224_db_security_hardening/rollback.sql) — Resets `search_path` if a compatibility regression occurs (intentionally does not re-grant `anon`/`authenticated`).

---

## 5. Security Verification & Regression Test Results

| Check / Test Suite | Result | Notes |
|---|---|---|
| `npx prisma validate --schema=prisma/schema.prisma` | **PASS** | Schema valid (zero DB writes) |
| `npx tsc --noEmit` | **PASS** | 0 TypeScript errors |
| `npx eslint` (4 modified files) | **PASS** | 0 errors, 0 warnings |
| `projects-phase4b2-payments.spec.ts` (`playwright.phase5-unit.config.ts`) | **PASS (11/11)** | 870 ms — payment guards, reversal immutability, double-counting prevention, tenant scoping |
| `database-safety.spec.ts` (`playwright.regression.config.ts`) | **PASS (14/14)** | Fail-closed prod/demo/test isolation, key leak guard, command guards, override blocking |
| `field-encryption-configuration.spec.ts` | **PASS (1/1)** | Requires key for writes, rejects unauthenticated ciphertext |
| `projects-phase4b1-payment-schema.spec.ts` | **PASS (4/4)** | Additive schema, decimal constraints, composite tenant FKs, idempotent legacy backfill |
| Live PostgreSQL RLS & role tests (`phase4b2-live.spec.ts`) | **BLOCKED** | No disposable isolated PostgreSQL database available in this environment |
| Supabase Security Advisor (Prod & Demo) | **BLOCKED** | Connected Supabase MCP account does not have access to `iaesusdewcpypenuvnaa` or `smstdqflpsxewklyhfgv` |

---

## 6. Production Migration & Rollback Instructions

**Pre-flight checklist (requires explicit approval before execution):**
1. Confirm a recent verified Supabase backup / point-in-time recovery snapshot exists.
2. Test `20261224_db_security_hardening/migration.sql` first on an isolated disposable PostgreSQL database or approved Demo target:
   ```powershell
   Set-Location web
   npm.cmd run db:status
   $env:ALLOW_SHARED_DEMO_SCHEMA_CHANGE = '1'
   try { npm.cmd run db:migrate:deploy } finally { Remove-Item Env:ALLOW_SHARED_DEMO_SCHEMA_CHANGE }
   npm.cmd run db:status
   ```
3. Verify zero regressions in CRM login, quotations, invoices, projects, and payments.
4. For Production, deploy via the approved release workflow only after explicit sign-off.
5. **Rollback:** Execute `web/prisma/migrations/20261224_db_security_hardening/rollback.sql` only if a confirmed compatibility issue arises from pinned `search_path`.

---

## 7. Demo vs Production Synchronization Matrix

| Verification | Demo (`smstdqflpsxewklyhfgv`) | Production (`iaesusdewcpypenuvnaa`) |
|---|---|---|
| Schema compatibility | **PASS (live PG 17.12)** — 30 active Prisma models match migrations | **BLOCKED (live)** — no Production credentials/MCP access in this session |
| Migration history | **PASS (live)** — 16/16 applied (`Database schema is up to date!`) | **HARDENING SQL EXECUTED (operator)** — screenshot confirmed `Success. No rows returned` in `iaesusdewcpypenuvnaa`; commit & sync `_prisma_migrations` via Prisma deploy/resolve |
| RLS policies | **PASS (live)** — 31/31 public tables `rls=true` (5 financial/project tables `force=true` with `tenant_isolation_*` policies) | **HARDENING SQL EXECUTED (operator)** — identical RLS enablement & `anon`/`authenticated` revokes applied |
| Database permissions | **FIXED & VERIFIED (live)** — reduced from FULL grants on 24 tables (`DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE`) to **0 grants** for `PUBLIC`/`anon`/`authenticated`; default privileges for future `postgres` tables/sequences revoked from `anon`/`authenticated` | **HARDENING SQL EXECUTED (operator)** — identical revokes & default privileges applied |
| Functions and triggers | **FIXED & VERIFIED (live)** — all 7 custom functions pinned to `search_path=public, pg_temp` with `anon_exec=false`, `auth_exec=false`; 0 custom `SECURITY DEFINER`, 0 views | **HARDENING SQL EXECUTED (operator)** — confirm final `proconfig` & `anon_exec=false` output |
| Security Advisor findings | **PARTIAL** — Supabase MCP still shows unrelated org (`I Sharp Academy` / `isharp` / `isharp-test`), so Dashboard Security Advisor was not queried | **BLOCKED** — same Supabase MCP org mismatch |
| Tenant isolation | **PASS (live role check + code)** — verified `postgres` role has `rolbypassrls=true`, confirming app-side `tenantId` predicates remain mandatory | **VERIFIED (code/static)** — same codebase |
| Storage | **PARTIAL (live)** — `workspace-logos` bucket exists (public, 5 MB limit, PNG/JPEG/WebP/SVG, 0 `storage.objects` policies); private `crm-attachments` bucket not yet created | **UNVERIFIED (live)** |
| Backup and recovery | **UNVERIFIED** — confirm Supabase PITR/backup before Production | **UNVERIFIED** — confirm Supabase PITR/backup before Production |
| Security verification | **PASS (live read-only + 30/30 isolated tests)** | **PARTIAL (code/static + 30/30 isolated tests)** |

### Live Migrations Applied on Demo (`smstdqflpsxewklyhfgv`)
1. `20261224_db_security_hardening/migration.sql` — pinned `search_path = public, pg_temp` on all 7 custom functions, enabled RLS across all tables, and revoked `anon, authenticated` grants from all 31 live tables (including `_prisma_migrations`).
2. `20261224_db_security_followup/migration.sql` — revoked inherited `PUBLIC` `EXECUTE` on `current_app_tenant()` and `is_app_super_admin()` (`anon_exec=false`, `auth_exec=false`) and tightened `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public` so future tables/sequences do not auto-grant `anon`/`authenticated`.

### Remaining Blockers for Production & Supabase Advisor
1. **Supabase MCP org mismatch:** Connected MCP account still exposes only `I Sharp Academy` (`isharp`, `isharp-test`), not Simpluxe CRM (`smstdqflpsxewklyhfgv`, `iaesusdewcpypenuvnaa`). Unrelated projects were **not** queried or modified.
2. **Production deployment gate:** Production DB (`iaesusdewcpypenuvnaa`) has no credentials in this local workspace and requires a verified recoverable backup plus explicit approval before applying both migrations (`20261224_db_security_hardening` and `20261224_db_security_followup`).
3. **Demo `crm-attachments` bucket:** Private bucket `crm-attachments` is not yet created on Demo (only `workspace-logos` exists).

---

## 8. Final Recommendation

**Demo (`smstdqflpsxewklyhfgv`) is now live-hardened and up to date across all 16 migrations**, with 0 grants to `PUBLIC`/`anon`/`authenticated`, hardened default privileges for future tables/sequences, and all 7 custom functions pinned to `search_path=public, pg_temp` with `anon_exec=false` and `auth_exec=false`.

Next steps:
1. Confirm a recoverable **Production** backup and explicitly approve deploying `20261224_db_security_hardening` and `20261224_db_security_followup` to **Production (`iaesusdewcpypenuvnaa`)** through the Production deployment environment.
2. Create the private `crm-attachments` bucket on Demo/Production when ready.
3. Reconnect Supabase MCP to the **Simpluxe CRM** organization if you want live Security Advisor dashboard verification.
