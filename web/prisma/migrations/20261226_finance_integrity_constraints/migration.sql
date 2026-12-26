-- Finance Integrity Layer: Idempotent CHECK Constraints & Allocation Guard Trigger.
-- Prevents invalid monetary states, overpayments, and over-allocations at the DB level.
-- Uses NOT VALID for CHECK constraints so existing historical rows will not block deployment;
-- all NEW inserts/updates are enforced immediately.
--
-- After auditing/repairing any legacy rows, run manually:
--   ALTER TABLE "public"."Invoice" VALIDATE CONSTRAINT "Invoice_amounts_non_negative_check";
--   ALTER TABLE "public"."Invoice" VALIDATE CONSTRAINT "Invoice_paid_within_total_check";
--   ALTER TABLE "public"."Invoice" VALIDATE CONSTRAINT "Invoice_balance_matches_ledger_check";
--   ALTER TABLE "public"."Payment" VALIDATE CONSTRAINT "Payment_amount_positive_check";
--   ALTER TABLE "public"."ProjectPaymentAllocation" VALIDATE CONSTRAINT "ProjectPaymentAllocation_amount_positive_check";
--   ALTER TABLE "public"."ProjectPaymentSchedule" VALIDATE CONSTRAINT "ProjectPaymentSchedule_amount_positive_check";

-- =============================================================================
-- 1. Idempotent Monetary CHECK Constraints
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Invoice_amounts_non_negative_check'
  ) THEN
    ALTER TABLE "public"."Invoice"
      ADD CONSTRAINT "Invoice_amounts_non_negative_check"
      CHECK (
        "totalAmount" >= 0
        AND "amount" >= 0
        AND "paidAmount" >= 0
        AND "balanceAmount" >= 0
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Invoice_paid_within_total_check'
  ) THEN
    ALTER TABLE "public"."Invoice"
      ADD CONSTRAINT "Invoice_paid_within_total_check"
      CHECK (
        "status" IN ('CANCELLED', 'VOID', 'REFUNDED')
        OR GREATEST("totalAmount", "amount") = 0
        OR "paidAmount" <= GREATEST("totalAmount", "amount")
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Invoice_balance_matches_ledger_check'
  ) THEN
    ALTER TABLE "public"."Invoice"
      ADD CONSTRAINT "Invoice_balance_matches_ledger_check"
      CHECK (
        ("status" IN ('CANCELLED', 'VOID', 'REFUNDED') AND "balanceAmount" = 0)
        OR (
          "status" NOT IN ('CANCELLED', 'VOID', 'REFUNDED')
          AND "balanceAmount" = GREATEST(0, GREATEST("totalAmount", "amount") - "paidAmount")
        )
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Payment_amount_positive_check'
  ) THEN
    ALTER TABLE "public"."Payment"
      ADD CONSTRAINT "Payment_amount_positive_check"
      CHECK ("amount" > 0) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectPaymentAllocation_amount_positive_check'
  ) THEN
    ALTER TABLE "public"."ProjectPaymentAllocation"
      ADD CONSTRAINT "ProjectPaymentAllocation_amount_positive_check"
      CHECK ("amount" > 0) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ProjectPaymentSchedule_amount_positive_check'
  ) THEN
    ALTER TABLE "public"."ProjectPaymentSchedule"
      ADD CONSTRAINT "ProjectPaymentSchedule_amount_positive_check"
      CHECK ("amount" > 0) NOT VALID;
  END IF;
END $$;

-- =============================================================================
-- 2. Allocation Integrity Trigger (guards against direct SQL or race bypasses)
-- =============================================================================

CREATE OR REPLACE FUNCTION "public"."enforce_project_payment_allocation_limits"()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment_amount numeric(12, 2);
  v_payment_status text;
  v_payment_reversed_at timestamp;
  v_payment_invoice_id text;
  v_allocated_for_payment numeric(12, 2);
  v_invoice_total numeric(12, 2);
  v_invoice_status text;
  v_invoice_direct_paid numeric(12, 2);
  v_invoice_alloc_paid numeric(12, 2);
  v_schedule_amount numeric(12, 2);
  v_schedule_status text;
  v_schedule_alloc_paid numeric(12, 2);
BEGIN
  IF NEW."amount" <= 0 THEN
    RAISE EXCEPTION 'Allocation amount must be greater than zero'
      USING ERRCODE = '22003';
  END IF;

  -- 1. Validate parent Payment row & remaining unallocated balance
  SELECT "amount", "status", "reversedAt", "invoiceId"
    INTO v_payment_amount, v_payment_status, v_payment_reversed_at, v_payment_invoice_id
  FROM "public"."Payment"
  WHERE "id" = NEW."paymentId" AND "tenantId" = NEW."tenantId"
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced payment does not exist for tenant'
      USING ERRCODE = '23503';
  END IF;

  IF v_payment_status <> 'SUCCESS' OR v_payment_reversed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Only active SUCCESS payments can be allocated'
      USING ERRCODE = '23514';
  END IF;

  IF v_payment_invoice_id IS NOT NULL THEN
    RAISE EXCEPTION 'Direct invoice payments cannot be allocated through project allocations'
      USING ERRCODE = '23514';
  END IF;

  SELECT COALESCE(SUM("amount"), 0)
    INTO v_allocated_for_payment
  FROM "public"."ProjectPaymentAllocation"
  WHERE "tenantId" = NEW."tenantId"
    AND "paymentId" = NEW."paymentId"
    AND ("id" IS DISTINCT FROM NEW."id");

  IF (v_allocated_for_payment + NEW."amount") > v_payment_amount THEN
    RAISE EXCEPTION 'Allocation (%) exceeds unallocated receipt balance (%)',
      NEW."amount", (v_payment_amount - v_allocated_for_payment)
      USING ERRCODE = '23514';
  END IF;

  -- 2. Validate Invoice remaining balance if allocated to an invoice
  IF NEW."invoiceId" IS NOT NULL THEN
    SELECT CASE WHEN "totalAmount" > 0 THEN "totalAmount" ELSE "amount" END, "status"
      INTO v_invoice_total, v_invoice_status
    FROM "public"."Invoice"
    WHERE "id" = NEW."invoiceId" AND "tenantId" = NEW."tenantId"
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Referenced invoice does not exist for tenant'
        USING ERRCODE = '23503';
    END IF;

    IF v_invoice_status IN ('CANCELLED', 'VOID', 'REFUNDED', 'DRAFT') THEN
      RAISE EXCEPTION 'Cannot allocate payment to invoice with status %', v_invoice_status
        USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM("amount"), 0)
      INTO v_invoice_direct_paid
    FROM "public"."Payment"
    WHERE "tenantId" = NEW."tenantId"
      AND "invoiceId" = NEW."invoiceId"
      AND "status" = 'SUCCESS'
      AND "reversedAt" IS NULL;

    SELECT COALESCE(SUM(a."amount"), 0)
      INTO v_invoice_alloc_paid
    FROM "public"."ProjectPaymentAllocation" a
    JOIN "public"."Payment" p
      ON p."id" = a."paymentId" AND p."tenantId" = a."tenantId"
    WHERE a."tenantId" = NEW."tenantId"
      AND a."invoiceId" = NEW."invoiceId"
      AND a."id" IS DISTINCT FROM NEW."id"
      AND p."invoiceId" IS NULL
      AND p."status" = 'SUCCESS'
      AND p."reversedAt" IS NULL;

    IF v_invoice_total > 0 AND (v_invoice_direct_paid + v_invoice_alloc_paid + NEW."amount") > v_invoice_total THEN
      RAISE EXCEPTION 'Allocation (%) exceeds invoice remaining balance (%)',
        NEW."amount", (v_invoice_total - v_invoice_direct_paid - v_invoice_alloc_paid)
        USING ERRCODE = '23514';
    END IF;
  END IF;

  -- 3. Validate Payment Schedule remaining balance if allocated to a schedule
  IF NEW."scheduleId" IS NOT NULL THEN
    SELECT "amount", "status"
      INTO v_schedule_amount, v_schedule_status
    FROM "public"."ProjectPaymentSchedule"
    WHERE "id" = NEW."scheduleId" AND "tenantId" = NEW."tenantId"
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Referenced payment schedule does not exist for tenant'
        USING ERRCODE = '23503';
    END IF;

    IF v_schedule_status <> 'SCHEDULED' THEN
      RAISE EXCEPTION 'Cannot allocate payment to schedule with status %', v_schedule_status
        USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(a."amount"), 0)
      INTO v_schedule_alloc_paid
    FROM "public"."ProjectPaymentAllocation" a
    JOIN "public"."Payment" p
      ON p."id" = a."paymentId" AND p."tenantId" = a."tenantId"
    WHERE a."tenantId" = NEW."tenantId"
      AND a."scheduleId" = NEW."scheduleId"
      AND a."id" IS DISTINCT FROM NEW."id"
      AND p."status" = 'SUCCESS'
      AND p."reversedAt" IS NULL;

    IF (v_schedule_alloc_paid + NEW."amount") > v_schedule_amount THEN
      RAISE EXCEPTION 'Allocation (%) exceeds schedule remaining balance (%)',
        NEW."amount", (v_schedule_amount - v_schedule_alloc_paid)
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "trg_enforce_project_payment_allocation_limits"
  ON "public"."ProjectPaymentAllocation";

CREATE TRIGGER "trg_enforce_project_payment_allocation_limits"
  BEFORE INSERT OR UPDATE ON "public"."ProjectPaymentAllocation"
  FOR EACH ROW
  EXECUTE FUNCTION "public"."enforce_project_payment_allocation_limits"();
