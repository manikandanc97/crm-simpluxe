-- Performance: Partial composite indexes for reminder dispatch queries.
-- Additive and safe (no table rewrites, no column changes, no dropped indexes).
-- Note: Prisma runs migrations inside a transaction block, so standard CREATE INDEX IF NOT EXISTS
-- is used here. On very large tables (>1M rows), run these definitions manually with
-- CREATE INDEX CONCURRENTLY outside a transaction before deploying.

-- 1. Due scheduled meeting reminders per tenant
CREATE INDEX IF NOT EXISTS "Meeting_tenantId_scheduled_reminderAt_idx"
  ON "public"."Meeting" ("tenantId", "reminderAt")
  WHERE "status" = 'SCHEDULED' AND "reminderAt" IS NOT NULL;

-- 2. Due open task reminders per tenant and assignee
CREATE INDEX IF NOT EXISTS "Task_tenantId_assignee_open_reminderDate_idx"
  ON "public"."Task" ("tenantId", "assignedToId", "reminderDate")
  WHERE "deletedAt" IS NULL
    AND "status" NOT IN ('COMPLETED', 'CANCELLED')
    AND "reminderDate" IS NOT NULL;
