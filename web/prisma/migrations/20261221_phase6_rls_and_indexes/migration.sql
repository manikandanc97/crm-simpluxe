-- Phase 6: Defense-in-depth RLS enablement & missing composite indexes
-- Safe & additive:
--   1. Enables RLS on remaining unprotected public application tables.
--      Prisma connects as table owner / postgres role, and anon/authenticated
--      already have 0 grants on public tables, so this closes the PostgREST
--      exposure gap without breaking application queries.
--   2. Adds the two missing indexes already declared in prisma/schema.prisma
--      for Notification unread counts and Task assigned+status queries.

ALTER TABLE "public"."InvoiceItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."MfaRecoveryCode" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."TenantInvoiceSettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."User" ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS "Notification_tenantId_userId_isRead_idx"
  ON "public"."Notification" ("tenantId", "userId", "isRead");

CREATE INDEX IF NOT EXISTS "Task_tenantId_deletedAt_assignedToId_status_idx"
  ON "public"."Task" ("tenantId", "deletedAt", "assignedToId", "status");
