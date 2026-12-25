-- P3 Database Performance & Integrity: Partial Active-Record Indexes + Status CHECK Constraints.
-- Additive and idempotent (no column drops, no table rewrites, no app code changes required).
-- Note: Mirrors 20261224_perf_partial_indexes. For very large tables (>1M rows), run
-- CREATE INDEX CONCURRENTLY manually outside a transaction block.

-- =============================================================================
-- 1. Partial Active-Record Indexes (WHERE "deletedAt" IS NULL)
-- =============================================================================

CREATE INDEX IF NOT EXISTS "Lead_tenantId_active_createdAt_idx"
  ON "public"."Lead" ("tenantId", "createdAt" DESC)
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "Lead_tenantId_active_stage_createdAt_idx"
  ON "public"."Lead" ("tenantId", "stage", "createdAt" DESC)
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "Customer_tenantId_active_createdAt_idx"
  ON "public"."Customer" ("tenantId", "createdAt" DESC)
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "Company_tenantId_active_createdAt_idx"
  ON "public"."Company" ("tenantId", "createdAt" DESC)
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "Task_tenantId_active_open_dueDate_idx"
  ON "public"."Task" ("tenantId", "dueDate")
  WHERE "deletedAt" IS NULL AND "status" NOT IN ('COMPLETED', 'CANCELLED');

CREATE INDEX IF NOT EXISTS "Deal_tenantId_active_stage_updatedAt_idx"
  ON "public"."Deal" ("tenantId", "stage", "updatedAt" DESC)
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "Quotation_tenantId_active_createdAt_idx"
  ON "public"."Quotation" ("tenantId", "createdAt" DESC)
  WHERE "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "Project_tenantId_active_status_createdAt_idx"
  ON "public"."Project" ("tenantId", "status", "createdAt" DESC)
  WHERE "deletedAt" IS NULL;

-- =============================================================================
-- 2. Idempotent Status CHECK Constraints (zero TypeScript changes needed)
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Invoice_status_check'
  ) THEN
    ALTER TABLE "public"."Invoice"
      ADD CONSTRAINT "Invoice_status_check"
      CHECK ("status" IN (
        'DRAFT', 'SENT', 'VIEWED', 'PARTIALLY_PAID',
        'PAID', 'OVERDUE', 'CANCELLED', 'VOID', 'REFUNDED'
      )) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Payment_status_check'
  ) THEN
    ALTER TABLE "public"."Payment"
      ADD CONSTRAINT "Payment_status_check"
      CHECK ("status" IN ('SUCCESS', 'PENDING', 'FAILED', 'REFUNDED')) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectPaymentSchedule_status_check'
  ) THEN
    ALTER TABLE "public"."ProjectPaymentSchedule"
      ADD CONSTRAINT "ProjectPaymentSchedule_status_check"
      CHECK ("status" IN ('SCHEDULED', 'CANCELLED')) NOT VALID;
  END IF;
END $$;
