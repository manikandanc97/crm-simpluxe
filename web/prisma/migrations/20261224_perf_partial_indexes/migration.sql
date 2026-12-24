-- Performance: Partial composite indexes for hot Dashboard, Analytics, and Reports queries.
-- Additive and safe (no table rewrites, no column changes, no dropped indexes).
-- Note: Prisma runs migrations inside a transaction block, so standard CREATE INDEX IF NOT EXISTS
-- is used here. On very large tables (>1M rows), run the same definitions manually with
-- CREATE INDEX CONCURRENTLY outside a transaction before deploying.

-- 1. Collected/active payments filtered by tenantId + paymentDate
CREATE INDEX IF NOT EXISTS "Payment_tenantId_success_active_date_idx"
  ON "public"."Payment" ("tenantId", "paymentDate")
  WHERE "status" = 'SUCCESS' AND "reversedAt" IS NULL;

-- 2. Open/overdue invoices with remaining balance filtered by tenantId + dueDate
CREATE INDEX IF NOT EXISTS "Invoice_tenantId_open_balance_due_idx"
  ON "public"."Invoice" ("tenantId", "dueDate")
  WHERE "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED', 'DRAFT')
    AND "balanceAmount" > 0;

-- 3. Recent project timeline events ordered by createdAt DESC
CREATE INDEX IF NOT EXISTS "TimelineEvent_tenantId_projectId_createdAt_idx"
  ON "public"."TimelineEvent" ("tenantId", "projectId", "createdAt" DESC)
  WHERE "projectId" IS NOT NULL;
