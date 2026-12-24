# Security Architecture & Guidelines

This document describes the **verified** security boundaries and controls governing Simpluxe CRM.

## 1. Authentication & Session Security
- Simpluxe CRM uses **Supabase SSR Authentication** (`@supabase/ssr`, `@supabase/supabase-js`).
- Next.js Proxy (`web/proxy.ts` and `web/lib/supabase/proxy.ts`) refreshes and propagates session cookies securely.
- Server handlers establish identity exclusively via verified server-side Supabase auth checks (`web/lib/server/auth-context.ts`). Client-supplied user IDs, roles, or tenant IDs are treated strictly as untrusted inputs.
- Super-admin / owner operations require the configured owner identity (`SUPER_ADMIN_EMAIL`) and applicable MFA checks. The controlled Demo account is strictly excluded from owner authorization.
- Account deletion (`DELETE /api/auth/account`) blocks deletion of the owner and Demo accounts and uses parameterized `tx.$executeRaw` queries scoped to `tenantId` inside a single transaction.

## 2. Multi-Tenant Isolation & RBAC
- Every CRM read, write, count, aggregate, export, and nested mutation derives `tenantId` from the verified server `AuthContext` and enforces tenant predicates in Prisma and raw SQL.
- Raw SQL queries use parameterized Prisma tagged template literals (`$queryRaw` / `$executeRaw`). No `$executeRawUnsafe` or `$queryRawUnsafe` calls remain in `web/app/api/auth/account/route.ts`.
- UI permission guards are strictly for UX. Authorization is enforced server-side via `Role` and `RolePermission` tables and `web/lib/server/auth/permissions.ts`.
- Composite `(id, tenantId)` foreign keys protect tenant consistency across `Project`, `ProjectMilestone`, `ProjectPaymentSchedule`, `ProjectPaymentAllocation`, `Invoice`, `Payment`, `Task`, and `TimelineEvent`.

## 3. Row Level Security (RLS) & PostgreSQL Privileges
- RLS is enabled across core application tables (with `FORCE ROW LEVEL SECURITY` applied on `Project`, `ProjectMilestone`, `ProjectPaymentSchedule`, `ProjectPaymentAllocation`, and `Payment`).
- Because the server-side Prisma database role may own tables or carry elevated privileges, **application-level tenant predicates remain mandatory** as the primary enforcement layer alongside RLS defense-in-depth.
- All database trigger and helper functions should pin an explicit `search_path = public, pg_temp` and revoke `EXECUTE` from `anon` (prepared in `web/prisma/migrations/20261224_db_security_hardening/migration.sql`, pending explicit production approval).
- PostgREST Data API roles (`anon`, `authenticated`) are explicitly revoked from sensitive and internal application tables.

## 4. Database Environment Isolation
- `web/lib/shared/database-safety.mjs` enforces fail-closed target validation across `development`, `test`, and `production`:
  - Production Supabase project ref (`iaesusdewcpypenuvnaa`) is blocked in `development`, `test`, and `demo` modes.
  - Shared non-production/Demo project ref (`smstdqflpsxewklyhfgv`) is blocked from destructive schema commands (`migrate reset`, `migrate dev`, `db push`, `db pull`, `db execute`, `migrate resolve`) and seed scripts.
  - Local development pins `SIMPLUXE_APP_ENV=development` and resolves database access to the approved Demo target.
  - Guarded Prisma CLI commands (`web/prisma.config.ts`) block datasource override flags (`--url`, `--schema`, `--config`, etc.) and require `ALLOW_SHARED_DEMO_SCHEMA_CHANGE=1` for shared Demo migrations.

## 5. Rate Limiting
- `web/lib/server/auth/rate-limit.ts` uses a lightweight **Upstash Redis REST helper** (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` via `fetch()`) with safe in-memory fallback when Upstash env vars are not configured.
- Public document verification (`GET /api/verify/[token]`) applies a dedicated per-IP in-memory rate limiter (`30` requests/minute) via `web/lib/server/security/document-security.ts`.

## 6. Sensitive Data, Credentials & Field Encryption
- `web/lib/shared/database-safety.mjs` (`assertPublicSupabaseKeys`) runs at build time via `web/next.config.ts` to block service-role or secret keys from being placed in `NEXT_PUBLIC_*` variables.
- Sensitive CRM fields use **AES-256-GCM** with random 12-byte IVs, 16-byte auth tags, and HKDF-SHA256 derived encryption/HMAC keys (`web/lib/server/encryption.ts`).
- Missing or invalid `FIELD_ENCRYPTION_KEY` fails closed with HTTP `503` (`FIELD_ENCRYPTION_CONFIG` / `FIELD_DECRYPTION_FAILED`). Historical plaintext rows created prior to encryption remain readable without silent corruption on valid ciphertexts.
- Document verification tokens (`Quotation` / `Invoice`) are stored **AES-256-GCM encrypted** alongside a SHA-256 `verificationTokenHash` for indexed lookup and constant-time snapshot integrity verification (`crypto.timingSafeEqual`).
- Personal data exports (`GET /api/auth/privacy/export-data`) and attachment endpoints return `Cache-Control: private, no-store`.

## 7. Storage Security
- Public images (`workspace-logos` bucket, 5 MB limit) validate file magic bytes (PNG, JPEG, WebP) and reject SVG payloads containing active script tags, `<foreignObject>`, `<iframe>`, inline event handlers (`on*=`), or `javascript:` URIs.
- Private attachments (`crm-attachments` bucket, 10 MB limit) verify lead ownership and `tenantId` **before** uploading to storage, validate storage path segments against traversal (`..`), and issue 5-minute signed download URLs through `GET /api/crm/leads/[id]/attachments/[attachmentId]/download` after re-checking tenant and lead ownership.
- `attachmentLink()` only permits relative `/api/...` paths and `http:`/`https:` URLs (rejecting `javascript:` / `data:` URIs).

## 8. Financial Data Integrity
- Financial totals, invoice counters, quotation numbering, and payment allocations are enforced inside database transactions using row-level locks (`FOR UPDATE`).
- Phase 4B.2 PostgreSQL triggers (`phase4b2_guard_allocation_write`, `phase4b2_guard_allocation_delete`, `phase4b2_guard_parent_financial_change`) enforce:
  - Positive amounts and valid target references within the same tenant and project.
  - Allocation totals cannot exceed receipt, invoice, or scheduled amounts.
  - Successful or allocated receipts cannot be hard-deleted; reversals require `REFUNDED` status and a non-empty `reversalReason`, and reversal metadata is immutable.
  - Closed projects reject financial mutations.

## 9. HTTP Security Headers
- Configured in `web/next.config.ts`: Content Security Policy (`CSP`), `Strict-Transport-Security` (production only), `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
