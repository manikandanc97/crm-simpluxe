-- Phase 4B.1: Extend the existing receipt ledger and add project schedules/allocations.
-- Additive only. Apply explicitly after review; this file is not run by this task.
BEGIN;

CREATE TYPE "public"."ProjectPaymentType" AS ENUM
  ('ADVANCE', 'PARTIAL', 'MILESTONE', 'FINAL', 'OTHER');

ALTER TABLE "public"."Invoice" ADD CONSTRAINT "Invoice_id_tenantId_key" UNIQUE ("id", "tenantId");
ALTER TABLE "public"."ProjectMilestone" ADD CONSTRAINT "ProjectMilestone_id_tenantId_key" UNIQUE ("id", "tenantId");

ALTER TABLE "public"."Payment"
  ALTER COLUMN "invoiceId" DROP NOT NULL,
  ADD COLUMN "projectId" TEXT,
  ADD COLUMN "paymentType" "public"."ProjectPaymentType";

ALTER TABLE "public"."Payment"
  ADD CONSTRAINT "Payment_invoiceId_tenantId_fkey"
    FOREIGN KEY ("invoiceId", "tenantId") REFERENCES "public"."Invoice"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Payment_projectId_tenantId_fkey"
    FOREIGN KEY ("projectId", "tenantId") REFERENCES "public"."Project"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "Payment_tenantId_projectId_paymentDate_idx"
  ON "public"."Payment"("tenantId", "projectId", "paymentDate");
CREATE UNIQUE INDEX "Payment_id_tenantId_key" ON "public"."Payment"("id", "tenantId");

CREATE TABLE "public"."ProjectPaymentSchedule" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "milestoneId" TEXT,
  "name" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "dueDate" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
  "notes" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectPaymentSchedule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProjectPaymentSchedule_amount_positive_check" CHECK ("amount" > 0),
  CONSTRAINT "ProjectPaymentSchedule_status_check" CHECK ("status" IN ('SCHEDULED', 'CANCELLED')),
  CONSTRAINT "ProjectPaymentSchedule_id_tenantId_key" UNIQUE ("id", "tenantId"),
  CONSTRAINT "ProjectPaymentSchedule_projectId_tenantId_fkey" FOREIGN KEY ("projectId", "tenantId") REFERENCES "public"."Project"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectPaymentSchedule_milestoneId_tenantId_fkey" FOREIGN KEY ("milestoneId", "tenantId") REFERENCES "public"."ProjectMilestone"("id", "tenantId") ON DELETE SET NULL ("milestoneId") ON UPDATE CASCADE,
  CONSTRAINT "ProjectPaymentSchedule_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProjectPaymentSchedule_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ProjectPaymentSchedule_tenantId_projectId_dueDate_idx" ON "public"."ProjectPaymentSchedule"("tenantId", "projectId", "dueDate");
CREATE INDEX "ProjectPaymentSchedule_tenantId_milestoneId_idx" ON "public"."ProjectPaymentSchedule"("tenantId", "milestoneId");
CREATE INDEX "ProjectPaymentSchedule_tenantId_status_dueDate_idx" ON "public"."ProjectPaymentSchedule"("tenantId", "status", "dueDate");

CREATE TABLE "public"."ProjectPaymentAllocation" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "invoiceId" TEXT,
  "scheduleId" TEXT,
  "amount" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectPaymentAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProjectPaymentAllocation_amount_positive_check" CHECK ("amount" > 0),
  CONSTRAINT "ProjectPaymentAllocation_target_check" CHECK ("invoiceId" IS NOT NULL OR "scheduleId" IS NOT NULL),
  CONSTRAINT "ProjectPaymentAllocation_id_tenantId_key" UNIQUE ("id", "tenantId"),
  CONSTRAINT "ProjectPaymentAllocation_paymentId_tenantId_fkey" FOREIGN KEY ("paymentId", "tenantId") REFERENCES "public"."Payment"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectPaymentAllocation_invoiceId_tenantId_fkey" FOREIGN KEY ("invoiceId", "tenantId") REFERENCES "public"."Invoice"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectPaymentAllocation_scheduleId_tenantId_fkey" FOREIGN KEY ("scheduleId", "tenantId") REFERENCES "public"."ProjectPaymentSchedule"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectPaymentAllocation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ProjectPaymentAllocation_tenantId_paymentId_idx" ON "public"."ProjectPaymentAllocation"("tenantId", "paymentId");
CREATE INDEX "ProjectPaymentAllocation_tenantId_invoiceId_idx" ON "public"."ProjectPaymentAllocation"("tenantId", "invoiceId");
CREATE INDEX "ProjectPaymentAllocation_tenantId_scheduleId_idx" ON "public"."ProjectPaymentAllocation"("tenantId", "scheduleId");

-- Serialize allocation writes on the payment row and enforce both receipt and target limits.
CREATE FUNCTION "public"."enforce_project_payment_allocation"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  payment_row "public"."Payment"%ROWTYPE;
  target_project_id TEXT;
  allocated_total DECIMAL(12,2);
  target_total DECIMAL(12,2);
BEGIN
  SELECT * INTO payment_row FROM "public"."Payment"
    WHERE "id" = NEW."paymentId" AND "tenantId" = NEW."tenantId" FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment allocation tenant/payment mismatch'; END IF;
  IF payment_row."status" <> 'SUCCESS' THEN RAISE EXCEPTION 'Only successful payments can be allocated'; END IF;

  IF NEW."invoiceId" IS NOT NULL THEN
    SELECT i."projectId", i."totalAmount" INTO target_project_id, target_total
      FROM "public"."Invoice" i WHERE i."id" = NEW."invoiceId" AND i."tenantId" = NEW."tenantId" FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice allocation tenant/invoice mismatch'; END IF;
    IF payment_row."projectId" IS NOT NULL AND target_project_id IS DISTINCT FROM payment_row."projectId" THEN
      RAISE EXCEPTION 'Invoice allocation must belong to the payment project';
    END IF;
    IF payment_row."projectId" IS NULL AND target_project_id IS NOT NULL THEN
      RAISE EXCEPTION 'Project invoice allocation requires a project-linked receipt';
    END IF;
  END IF;
  IF NEW."scheduleId" IS NOT NULL THEN
    SELECT s."projectId", s."amount" INTO target_project_id, target_total
      FROM "public"."ProjectPaymentSchedule" s WHERE s."id" = NEW."scheduleId" AND s."tenantId" = NEW."tenantId" FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Schedule allocation tenant/schedule mismatch'; END IF;
    IF payment_row."projectId" IS NULL THEN RAISE EXCEPTION 'Schedule allocation requires a project-linked receipt'; END IF;
    IF target_project_id IS DISTINCT FROM payment_row."projectId" THEN
      RAISE EXCEPTION 'Schedule allocation must belong to the payment project';
    END IF;
  END IF;

  SELECT COALESCE(SUM(a."amount"), 0) INTO allocated_total
    FROM "public"."ProjectPaymentAllocation" a
    WHERE a."paymentId" = NEW."paymentId" AND a."tenantId" = NEW."tenantId"
      AND (TG_OP = 'INSERT' OR a."id" <> NEW."id");
  IF allocated_total + NEW."amount" > payment_row."amount" THEN
    RAISE EXCEPTION 'Allocations cannot exceed receipt amount';
  END IF;

  IF NEW."invoiceId" IS NOT NULL THEN
    SELECT COALESCE(SUM(a."amount"), 0) INTO allocated_total
      FROM "public"."ProjectPaymentAllocation" a
      WHERE a."invoiceId" = NEW."invoiceId" AND a."tenantId" = NEW."tenantId"
        AND (TG_OP = 'INSERT' OR a."id" <> NEW."id");
    IF allocated_total + NEW."amount" > target_total THEN
      RAISE EXCEPTION 'Invoice allocations cannot exceed invoice total';
    END IF;
  END IF;
  IF NEW."scheduleId" IS NOT NULL THEN
    SELECT COALESCE(SUM(a."amount"), 0) INTO allocated_total
      FROM "public"."ProjectPaymentAllocation" a
      WHERE a."scheduleId" = NEW."scheduleId" AND a."tenantId" = NEW."tenantId"
        AND (TG_OP = 'INSERT' OR a."id" <> NEW."id");
    IF allocated_total + NEW."amount" > target_total THEN
      RAISE EXCEPTION 'Schedule allocations cannot exceed scheduled amount';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- A legacy payment may have only one compatibility allocation for its direct invoice link.
CREATE UNIQUE INDEX "ProjectPaymentAllocation_legacy_receipt_invoice_key"
  ON "public"."ProjectPaymentAllocation"("tenantId", "paymentId", "invoiceId")
  WHERE "invoiceId" IS NOT NULL AND "scheduleId" IS NULL;

-- Preserve allocations in audit history; receipt and schedule rows cannot be deleted while referenced.
REVOKE ALL ON FUNCTION "public"."enforce_project_payment_allocation"() FROM PUBLIC, anon, authenticated;

-- Backfill before guards: preserve every receipt exactly once, including non-project invoices.
-- Resolve project association only from the existing linked invoice; never infer type or date.
UPDATE "public"."Payment" p
SET "projectId" = i."projectId"
FROM "public"."Invoice" i
WHERE p."invoiceId" = i."id" AND p."tenantId" = i."tenantId"
  AND p."projectId" IS NULL AND i."projectId" IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "public"."Payment" p
    LEFT JOIN "public"."Invoice" i ON i."id" = p."invoiceId" AND i."tenantId" = p."tenantId"
    WHERE p."invoiceId" IS NOT NULL AND i."id" IS NULL
  ) THEN RAISE EXCEPTION 'Cannot backfill payment allocations: legacy payment references a missing invoice'; END IF;
  IF EXISTS (
    SELECT 1 FROM "public"."Invoice" i
    WHERE i."paidAmount" < 0 OR i."balanceAmount" < 0
  ) THEN RAISE EXCEPTION 'Cannot migrate: negative legacy invoice totals require manual reconciliation'; END IF;
END $$;

INSERT INTO "public"."ProjectPaymentAllocation" ("id", "tenantId", "paymentId", "invoiceId", "amount", "createdAt")
SELECT 'legacy-allocation-' || p."id", p."tenantId", p."id", p."invoiceId", p."amount", p."createdAt"
FROM "public"."Payment" p
WHERE p."invoiceId" IS NOT NULL
ON CONFLICT ("id") DO NOTHING;

-- Guards are installed after legacy validation/backfill; future writes serialize on receipt and target rows.
CREATE TRIGGER "ProjectPaymentAllocation_guard_insert_update"
BEFORE INSERT OR UPDATE ON "public"."ProjectPaymentAllocation"
FOR EACH ROW EXECUTE FUNCTION "public"."enforce_project_payment_allocation"();

CREATE FUNCTION "public"."guard_project_payment_allocation_delete"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE payment_row "public"."Payment"%ROWTYPE;
BEGIN
  SELECT * INTO payment_row FROM "public"."Payment"
    WHERE "id" = OLD."paymentId" AND "tenantId" = OLD."tenantId" FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment allocation tenant/payment mismatch'; END IF;
  IF payment_row."projectId" IS NOT NULL THEN
    PERFORM 1 FROM "public"."Project"
      WHERE "id" = payment_row."projectId" AND "tenantId" = OLD."tenantId" FOR UPDATE;
    IF EXISTS (SELECT 1 FROM "public"."Project" WHERE "id" = payment_row."projectId" AND "tenantId" = OLD."tenantId" AND "status" = 'CLOSED') THEN
      RAISE EXCEPTION 'Cannot reverse allocations on a CLOSED project';
    END IF;
  END IF;
  IF OLD."invoiceId" IS NOT NULL THEN
    PERFORM 1 FROM "public"."Invoice" WHERE "id" = OLD."invoiceId" AND "tenantId" = OLD."tenantId" FOR UPDATE;
  END IF;
  IF OLD."scheduleId" IS NOT NULL THEN
    PERFORM 1 FROM "public"."ProjectPaymentSchedule" WHERE "id" = OLD."scheduleId" AND "tenantId" = OLD."tenantId" FOR UPDATE;
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER "ProjectPaymentAllocation_guard_delete"
BEFORE DELETE ON "public"."ProjectPaymentAllocation"
FOR EACH ROW EXECUTE FUNCTION "public"."guard_project_payment_allocation_delete"();
REVOKE ALL ON FUNCTION "public"."guard_project_payment_allocation_delete"() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['ProjectPaymentSchedule', 'ProjectPaymentAllocation'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('CREATE POLICY %I ON public.%I AS PERMISSIVE FOR ALL TO public USING ("tenantId" = public.current_app_tenant() OR public.is_app_super_admin()) WITH CHECK ("tenantId" = public.current_app_tenant() OR public.is_app_super_admin())',
      'tenant_isolation_' || lower(table_name), table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', table_name);
  END LOOP;
END $$;

ALTER TABLE "public"."Payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Payment" FORCE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "tenant_isolation_payment" ON "public"."Payment" AS PERMISSIVE FOR ALL TO public
    USING ("tenantId" = "public"."current_app_tenant"() OR "public"."is_app_super_admin"())
    WITH CHECK ("tenantId" = "public"."current_app_tenant"() OR "public"."is_app_super_admin"());
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
REVOKE ALL ON TABLE "public"."Payment" FROM anon, authenticated;

COMMIT;
