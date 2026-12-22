-- Phase 4B.2 corrective integrity layer. Phase 4B.1 is already applied.
-- Allocation rows may target an invoice, a schedule, or both. A row consumes
-- cash once, but independently satisfies each target's limit.
BEGIN;

ALTER TABLE "public"."Payment"
  ADD COLUMN "reversedAt" TIMESTAMP(3),
  ADD COLUMN "reversalReason" TEXT,
  ADD COLUMN "reversedById" TEXT,
  ADD CONSTRAINT "Payment_reversal_fields_check" CHECK (
    ("reversedAt" IS NULL AND "reversalReason" IS NULL AND "reversedById" IS NULL)
    OR ("reversedAt" IS NOT NULL AND "reversalReason" IS NOT NULL AND length(btrim("reversalReason")) > 0)
  ),
  ADD CONSTRAINT "Payment_reversedById_fkey" FOREIGN KEY ("reversedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve historical inactive allocations. They are not effective finance and
-- are not silently deleted; active rows alone participate in current limits.
CREATE OR REPLACE FUNCTION "public"."phase4b2_guard_allocation_write"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE p "public"."Payment"%ROWTYPE;
DECLARE old_p "public"."Payment"%ROWTYPE;
DECLARE invoice_row "public"."Invoice"%ROWTYPE;
DECLARE schedule_row "public"."ProjectPaymentSchedule"%ROWTYPE;
DECLARE project_id TEXT;
DECLARE receipt_invoice NUMERIC(12,2);
DECLARE receipt_schedule NUMERIC(12,2);
DECLARE invoice_direct NUMERIC(12,2);
DECLARE invoice_allocated NUMERIC(12,2);
DECLARE invoice_new_allocation NUMERIC(12,2);
DECLARE schedule_allocated NUMERIC(12,2);
DECLARE target RECORD;
DECLARE old_invoice_id TEXT;
DECLARE old_schedule_id TEXT;
DECLARE current_allocation_id TEXT;
DECLARE old_project_id TEXT;
BEGIN
  -- Lock receipt first, then sorted targets, then project. UPDATE also locks
  -- old receipt/targets so reassignment cannot race either prior target.
  IF TG_OP = 'UPDATE' THEN
    IF OLD."paymentId" <> NEW."paymentId" THEN
      FOR target IN SELECT DISTINCT x.id FROM (VALUES (OLD."paymentId"), (NEW."paymentId")) x(id) ORDER BY x.id LOOP
        PERFORM 1 FROM "public"."Payment" WHERE "id" = target.id AND "tenantId" = NEW."tenantId" FOR UPDATE;
      END LOOP;
    ELSE
      PERFORM 1 FROM "public"."Payment" WHERE "id"=NEW."paymentId" AND "tenantId"=NEW."tenantId" FOR UPDATE;
    END IF;
  ELSE
    PERFORM 1 FROM "public"."Payment" WHERE "id" = NEW."paymentId" AND "tenantId" = NEW."tenantId" FOR UPDATE;
  END IF;
  SELECT * INTO p FROM "public"."Payment" WHERE "id" = NEW."paymentId" AND "tenantId" = NEW."tenantId";
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment allocation tenant/payment mismatch'; END IF;
  IF p."status" <> 'SUCCESS' OR p."reversedAt" IS NOT NULL THEN RAISE EXCEPTION 'Only active successful receipts can be allocated'; END IF;
  IF NEW."amount" <= 0 OR (NEW."invoiceId" IS NULL AND NEW."scheduleId" IS NULL) THEN RAISE EXCEPTION 'Allocation requires a positive amount and at least one target'; END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD."tenantId" IS DISTINCT FROM NEW."tenantId" THEN RAISE EXCEPTION 'Allocation tenant cannot be changed'; END IF;
    SELECT * INTO old_p FROM "public"."Payment" WHERE "id"=OLD."paymentId" AND "tenantId"=OLD."tenantId";
    old_project_id := old_p."projectId";
    old_invoice_id := OLD."invoiceId"; old_schedule_id := OLD."scheduleId"; current_allocation_id := OLD."id";
  END IF;
  FOR target IN
    SELECT DISTINCT t.kind, t.id FROM (
      SELECT 'I'::text AS kind, x.id FROM (VALUES (NEW."invoiceId"), (old_invoice_id)) x(id) WHERE x.id IS NOT NULL
      UNION ALL
      SELECT 'S'::text AS kind, x.id FROM (VALUES (NEW."scheduleId"), (old_schedule_id)) x(id) WHERE x.id IS NOT NULL
    ) t ORDER BY t.id, t.kind
  LOOP
    IF target.kind = 'I' THEN
      PERFORM 1 FROM "public"."Invoice" WHERE "id" = target.id AND "tenantId" = NEW."tenantId" FOR UPDATE;
    ELSE
      PERFORM 1 FROM "public"."ProjectPaymentSchedule" WHERE "id" = target.id AND "tenantId" = NEW."tenantId" FOR UPDATE;
    END IF;
  END LOOP;
  IF NEW."invoiceId" IS NOT NULL THEN
    SELECT * INTO invoice_row FROM "public"."Invoice" WHERE "id" = NEW."invoiceId" AND "tenantId" = NEW."tenantId";
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice allocation tenant mismatch'; END IF;
    IF invoice_row."status" IN ('CANCELLED', 'VOID', 'REFUNDED', 'DRAFT') THEN RAISE EXCEPTION 'Invoice does not accept allocations'; END IF;
    IF p."projectId" IS DISTINCT FROM invoice_row."projectId" THEN RAISE EXCEPTION 'Invoice and receipt project mismatch'; END IF;
    IF p."invoiceId" IS NOT NULL AND p."invoiceId" <> NEW."invoiceId" THEN RAISE EXCEPTION 'Invoice-linked receipt cannot be allocated to a different invoice'; END IF;
  END IF;
  IF NEW."scheduleId" IS NOT NULL THEN
    SELECT * INTO schedule_row FROM "public"."ProjectPaymentSchedule" WHERE "id" = NEW."scheduleId" AND "tenantId" = NEW."tenantId";
    IF NOT FOUND THEN RAISE EXCEPTION 'Schedule allocation tenant mismatch'; END IF;
    IF schedule_row."status" <> 'SCHEDULED' THEN RAISE EXCEPTION 'Schedule does not accept allocations'; END IF;
    IF p."projectId" IS NULL OR p."projectId" <> schedule_row."projectId" THEN RAISE EXCEPTION 'Schedule and receipt project mismatch'; END IF;
      IF schedule_row."milestoneId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "public"."ProjectMilestone" m WHERE m."id" = schedule_row."milestoneId" AND m."tenantId" = NEW."tenantId" AND m."projectId" = schedule_row."projectId" AND m."status"<>'BLOCKED') THEN RAISE EXCEPTION 'Milestone and schedule project/status mismatch'; END IF;
  END IF;

  project_id := p."projectId";
  FOR target IN SELECT DISTINCT x.id FROM (VALUES (project_id), (old_project_id)) x(id) WHERE x.id IS NOT NULL ORDER BY x.id LOOP
    PERFORM 1 FROM "public"."Project" WHERE "id"=target.id AND "tenantId"=NEW."tenantId" AND "status"<>'CLOSED' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Cannot mutate allocations for a closed or missing project'; END IF;
  END LOOP;

  SELECT COALESCE(sum(a."amount"),0) INTO receipt_invoice FROM "public"."ProjectPaymentAllocation" a
    JOIN "public"."Payment" r ON r."id"=a."paymentId" AND r."tenantId"=a."tenantId"
    WHERE a."paymentId"=NEW."paymentId" AND a."tenantId"=NEW."tenantId" AND a."invoiceId" IS NOT NULL
      AND r."status"='SUCCESS' AND r."reversedAt" IS NULL AND a."id" IS DISTINCT FROM current_allocation_id;
  SELECT COALESCE(sum(a."amount"),0) INTO receipt_schedule FROM "public"."ProjectPaymentAllocation" a
    JOIN "public"."Payment" r ON r."id"=a."paymentId" AND r."tenantId"=a."tenantId"
    WHERE a."paymentId"=NEW."paymentId" AND a."tenantId"=NEW."tenantId" AND a."scheduleId" IS NOT NULL
      AND r."status"='SUCCESS' AND r."reversedAt" IS NULL AND a."id" IS DISTINCT FROM current_allocation_id;
  IF NEW."invoiceId" IS NOT NULL AND receipt_invoice + NEW."amount" > p."amount" THEN RAISE EXCEPTION 'Receipt invoice allocations exceed receipt amount'; END IF;
  IF NEW."scheduleId" IS NOT NULL AND receipt_schedule + NEW."amount" > p."amount" THEN RAISE EXCEPTION 'Receipt schedule allocations exceed receipt amount'; END IF;

  IF NEW."invoiceId" IS NOT NULL THEN
    SELECT COALESCE(sum("amount"),0) INTO invoice_direct FROM "public"."Payment"
      WHERE "invoiceId"=NEW."invoiceId" AND "tenantId"=NEW."tenantId" AND "status"='SUCCESS' AND "reversedAt" IS NULL;
    SELECT COALESCE(sum(a."amount"),0) INTO invoice_allocated FROM "public"."ProjectPaymentAllocation" a
      JOIN "public"."Payment" r ON r."id"=a."paymentId" AND r."tenantId"=a."tenantId"
      WHERE a."invoiceId"=NEW."invoiceId" AND a."tenantId"=NEW."tenantId" AND r."status"='SUCCESS' AND r."reversedAt" IS NULL
        AND r."invoiceId" IS DISTINCT FROM NEW."invoiceId" AND a."id" IS DISTINCT FROM current_allocation_id;
    invoice_new_allocation := 0;
    IF p."invoiceId" IS DISTINCT FROM NEW."invoiceId" THEN
      invoice_new_allocation := NEW."amount";
    END IF;
    IF invoice_direct + invoice_allocated + invoice_new_allocation > invoice_row."totalAmount" THEN RAISE EXCEPTION 'Effective invoice receipts exceed invoice total'; END IF;
  END IF;
  IF NEW."scheduleId" IS NOT NULL THEN
    SELECT COALESCE(sum(a."amount"),0) INTO schedule_allocated FROM "public"."ProjectPaymentAllocation" a
      JOIN "public"."Payment" r ON r."id"=a."paymentId" AND r."tenantId"=a."tenantId"
      WHERE a."scheduleId"=NEW."scheduleId" AND a."tenantId"=NEW."tenantId" AND r."status"='SUCCESS' AND r."reversedAt" IS NULL AND a."id" IS DISTINCT FROM current_allocation_id;
    IF schedule_allocated + NEW."amount" > schedule_row."amount" THEN RAISE EXCEPTION 'Effective schedule receipts exceed scheduled amount'; END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."phase4b2_guard_allocation_delete"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE p "public"."Payment"%ROWTYPE;
DECLARE target RECORD;
BEGIN
  SELECT * INTO p FROM "public"."Payment" WHERE "id"=OLD."paymentId" AND "tenantId"=OLD."tenantId" FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment allocation tenant/payment mismatch'; END IF;
  FOR target IN SELECT t.kind,t.id FROM (SELECT 'I'::text kind,OLD."invoiceId" id UNION ALL SELECT 'S'::text,OLD."scheduleId") t WHERE t.id IS NOT NULL ORDER BY t.id,t.kind LOOP
    IF target.kind='I' THEN PERFORM 1 FROM "public"."Invoice" WHERE "id"=target.id AND "tenantId"=OLD."tenantId" FOR UPDATE;
    ELSE PERFORM 1 FROM "public"."ProjectPaymentSchedule" WHERE "id"=target.id AND "tenantId"=OLD."tenantId" FOR UPDATE; END IF;
  END LOOP;
  IF p."projectId" IS NOT NULL THEN
    PERFORM 1 FROM "public"."Project" WHERE "id"=p."projectId" AND "tenantId"=OLD."tenantId" AND "status"<>'CLOSED' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Cannot remove allocations for a closed or missing project'; END IF;
  END IF;
  RETURN OLD;
END;
$$;

-- Parent updates cannot invalidate active allocations. Lock targets in stable ID
-- order; reductions/reassignment/status changes are rejected with actionable errors.
CREATE OR REPLACE FUNCTION "public"."phase4b2_guard_parent_financial_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE effective NUMERIC(12,2);
DECLARE invoice_total NUMERIC(12,2);
DECLARE project_target RECORD;
DECLARE financial_change BOOLEAN;
DECLARE old_payment_project_id TEXT;
BEGIN
  IF TG_TABLE_NAME='Payment' THEN
    IF TG_OP='DELETE' THEN
      IF OLD."status"='SUCCESS' OR OLD."reversedAt" IS NOT NULL OR EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."paymentId"=OLD."id" AND a."tenantId"=OLD."tenantId") THEN RAISE EXCEPTION 'Successful or allocated receipts cannot be permanently deleted; reverse them'; END IF;
      RETURN OLD;
    END IF;
    IF NEW."reversedAt" IS NOT NULL AND NEW."status"<>'REFUNDED' THEN RAISE EXCEPTION 'A reversed receipt must have REFUNDED status'; END IF;
    IF TG_OP='UPDATE' THEN
      old_payment_project_id := OLD."projectId";
      IF OLD."status"='REFUNDED' OR OLD."reversedAt" IS NOT NULL THEN
        IF NEW."status" IS DISTINCT FROM OLD."status" OR NEW."reversedAt" IS DISTINCT FROM OLD."reversedAt" OR NEW."reversalReason" IS DISTINCT FROM OLD."reversalReason" OR NEW."reversedById" IS DISTINCT FROM OLD."reversedById" THEN
          RAISE EXCEPTION 'Reversed receipt status and reversal metadata are immutable';
        END IF;
      END IF;
      IF OLD."projectId" IS DISTINCT FROM NEW."projectId" AND EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."paymentId"=OLD."id" AND a."tenantId"=OLD."tenantId") THEN RAISE EXCEPTION 'Cannot move a receipt with allocation history'; END IF;
      IF OLD."invoiceId" IS DISTINCT FROM NEW."invoiceId" AND EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."paymentId"=OLD."id" AND a."tenantId"=OLD."tenantId") THEN RAISE EXCEPTION 'Cannot change invoice link while receipt allocations exist'; END IF;
      IF OLD."status"<>'SUCCESS' AND NEW."status"='SUCCESS' AND EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."paymentId"=OLD."id" AND a."tenantId"=OLD."tenantId") THEN RAISE EXCEPTION 'Remove historical inactive allocations before activating this receipt'; END IF;
      IF OLD."status"='SUCCESS' AND OLD."reversedAt" IS NULL AND NEW."status"<>'SUCCESS' AND (NEW."status"<>'REFUNDED' OR NEW."reversedAt" IS NULL OR NEW."reversalReason" IS NULL OR length(btrim(NEW."reversalReason"))=0) THEN RAISE EXCEPTION 'Successful receipts require an audited refund/reversal'; END IF;
      IF (NEW."status"<>'SUCCESS' OR NEW."reversedAt" IS NOT NULL OR NEW."amount"<OLD."amount") AND EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."paymentId"=OLD."id" AND a."tenantId"=OLD."tenantId" AND OLD."status"='SUCCESS' AND OLD."reversedAt" IS NULL) THEN RAISE EXCEPTION 'Remove allocations before changing receipt status or reducing amount'; END IF;
      financial_change := NEW."amount" IS DISTINCT FROM OLD."amount" OR NEW."status" IS DISTINCT FROM OLD."status" OR NEW."projectId" IS DISTINCT FROM OLD."projectId" OR NEW."invoiceId" IS DISTINCT FROM OLD."invoiceId" OR NEW."reversedAt" IS DISTINCT FROM OLD."reversedAt" OR NEW."reversalReason" IS DISTINCT FROM OLD."reversalReason";
    ELSE
      financial_change := TRUE;
    END IF;
    IF NEW."invoiceId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "public"."Invoice" i WHERE i."id"=NEW."invoiceId" AND i."tenantId"=NEW."tenantId" AND i."projectId" IS NOT DISTINCT FROM NEW."projectId" AND i."status" NOT IN ('CANCELLED','VOID','REFUNDED','DRAFT')) THEN RAISE EXCEPTION 'Receipt and invoice tenant/project/status mismatch'; END IF;
    IF NEW."status"='SUCCESS' AND NEW."reversedAt" IS NULL AND NEW."invoiceId" IS NOT NULL THEN
      PERFORM 1 FROM "public"."Invoice" WHERE "id"=NEW."invoiceId" AND "tenantId"=NEW."tenantId" FOR UPDATE;
      SELECT "totalAmount" INTO invoice_total FROM "public"."Invoice" WHERE "id"=NEW."invoiceId" AND "tenantId"=NEW."tenantId";
      SELECT COALESCE(sum(p."amount"),0) INTO effective FROM "public"."Payment" p WHERE p."invoiceId"=NEW."invoiceId" AND p."tenantId"=NEW."tenantId" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL AND (TG_OP='INSERT' OR p."id"<>NEW."id");
      IF effective+NEW."amount"+(SELECT COALESCE(sum(a."amount"),0) FROM "public"."ProjectPaymentAllocation" a JOIN "public"."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId" WHERE a."invoiceId"=NEW."invoiceId" AND a."tenantId"=NEW."tenantId" AND p."invoiceId" IS DISTINCT FROM NEW."invoiceId" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL)>invoice_total THEN RAISE EXCEPTION 'Direct and allocated invoice receipts exceed invoice total'; END IF;
    END IF;
    IF financial_change THEN
      FOR project_target IN SELECT DISTINCT x.id FROM (VALUES (NEW."projectId"), (old_payment_project_id)) x(id) WHERE x.id IS NOT NULL ORDER BY x.id LOOP
        PERFORM 1 FROM "public"."Project" WHERE "id"=project_target.id AND "tenantId"=NEW."tenantId" AND "status"<>'CLOSED' FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Cannot mutate a receipt for a closed or missing project'; END IF;
      END LOOP;
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME='Invoice' THEN
    IF NEW."tenantId" IS DISTINCT FROM OLD."tenantId" AND (EXISTS (SELECT 1 FROM "public"."Payment" p WHERE p."invoiceId"=OLD."id" AND p."tenantId"=OLD."tenantId") OR EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."invoiceId"=OLD."id" AND a."tenantId"=OLD."tenantId")) THEN RAISE EXCEPTION 'Cannot change tenant of an invoiced or allocated invoice'; END IF;
    IF NEW."totalAmount" IS DISTINCT FROM OLD."totalAmount" OR NEW."status" IS DISTINCT FROM OLD."status" OR NEW."projectId" IS DISTINCT FROM OLD."projectId" THEN
      FOR project_target IN SELECT DISTINCT x.id FROM (VALUES (NEW."projectId"), (OLD."projectId")) x(id) WHERE x.id IS NOT NULL ORDER BY x.id LOOP
        PERFORM 1 FROM "public"."Project" WHERE "id"=project_target.id AND "tenantId"=NEW."tenantId" AND "status"<>'CLOSED' FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Cannot mutate invoice financials for a closed or missing project'; END IF;
      END LOOP;
    END IF;
    IF NEW."status" IN ('CANCELLED','VOID','REFUNDED','DRAFT') AND (EXISTS (SELECT 1 FROM "public"."Payment" p WHERE p."invoiceId"=OLD."id" AND p."tenantId"=OLD."tenantId" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL) OR EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a JOIN "public"."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId" WHERE a."invoiceId"=OLD."id" AND a."tenantId"=OLD."tenantId" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL)) THEN RAISE EXCEPTION 'Reverse or remove receipts before cancelling invoice'; END IF;
    SELECT COALESCE(sum(p."amount"),0) INTO effective FROM "public"."Payment" p WHERE p."invoiceId"=OLD."id" AND p."tenantId"=OLD."tenantId" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL;
    SELECT effective+COALESCE(sum(a."amount"),0) INTO effective FROM "public"."ProjectPaymentAllocation" a JOIN "public"."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId" WHERE a."invoiceId"=OLD."id" AND a."tenantId"=OLD."tenantId" AND p."invoiceId" IS DISTINCT FROM OLD."id" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL;
    IF NEW."totalAmount"<effective OR NEW."projectId" IS DISTINCT FROM OLD."projectId" AND (EXISTS (SELECT 1 FROM "public"."Payment" p WHERE p."invoiceId"=OLD."id" AND p."tenantId"=OLD."tenantId") OR EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."invoiceId"=OLD."id" AND a."tenantId"=OLD."tenantId")) THEN RAISE EXCEPTION 'Invoice update would invalidate receipt history or allocations'; END IF;
    IF NEW."totalAmount" IS DISTINCT FROM OLD."totalAmount" OR NEW."paidAmount" IS DISTINCT FROM OLD."paidAmount" OR NEW."balanceAmount" IS DISTINCT FROM OLD."balanceAmount" THEN
      IF NEW."paidAmount"<>effective OR NEW."balanceAmount"<>GREATEST(NEW."totalAmount"-effective,0) THEN RAISE EXCEPTION 'Invoice paid/balance totals do not match successful receipt ledger'; END IF;
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME='ProjectPaymentSchedule' THEN
    IF TG_OP='INSERT' THEN
      PERFORM 1 FROM "public"."Project" WHERE "id"=NEW."projectId" AND "tenantId"=NEW."tenantId" AND "status"<>'CLOSED' FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Cannot create a payment schedule for a closed or missing project'; END IF;
      IF NEW."milestoneId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "public"."ProjectMilestone" m WHERE m."id"=NEW."milestoneId" AND m."tenantId"=NEW."tenantId" AND m."projectId"=NEW."projectId" AND m."status"<>'BLOCKED') THEN RAISE EXCEPTION 'Schedule milestone must be active and belong to the same tenant/project'; END IF;
      RETURN NEW;
    END IF;
    IF NEW."tenantId" IS DISTINCT FROM OLD."tenantId" AND EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."scheduleId"=OLD."id" AND a."tenantId"=OLD."tenantId") THEN RAISE EXCEPTION 'Cannot change tenant of an allocated schedule'; END IF;
    FOR project_target IN SELECT DISTINCT x.id FROM (VALUES (NEW."projectId"), (OLD."projectId")) x(id) WHERE x.id IS NOT NULL ORDER BY x.id LOOP
      PERFORM 1 FROM "public"."Project" WHERE "id"=project_target.id AND "tenantId"=NEW."tenantId" AND "status"<>'CLOSED' FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Cannot mutate schedule for a closed or missing project'; END IF;
    END LOOP;
    SELECT COALESCE(sum(a."amount"),0) INTO effective FROM "public"."ProjectPaymentAllocation" a JOIN "public"."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId" WHERE a."scheduleId"=OLD."id" AND a."tenantId"=OLD."tenantId" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL;
    IF NEW."amount"<effective OR (NEW."status"<>'SCHEDULED' OR NEW."projectId" IS DISTINCT FROM OLD."projectId" OR NEW."milestoneId" IS DISTINCT FROM OLD."milestoneId") AND EXISTS (SELECT 1 FROM "public"."ProjectPaymentAllocation" a WHERE a."scheduleId"=OLD."id" AND a."tenantId"=OLD."tenantId") THEN RAISE EXCEPTION 'Schedule update would invalidate allocation history'; END IF;
    IF NEW."milestoneId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "public"."ProjectMilestone" m WHERE m."id"=NEW."milestoneId" AND m."tenantId"=NEW."tenantId" AND m."projectId"=NEW."projectId") THEN RAISE EXCEPTION 'Milestone and schedule project mismatch'; END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME='ProjectMilestone' THEN
    IF NEW."status"='BLOCKED' AND EXISTS (SELECT 1 FROM "public"."ProjectPaymentSchedule" s JOIN "public"."ProjectPaymentAllocation" a ON a."scheduleId"=s."id" AND a."tenantId"=s."tenantId" JOIN "public"."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId" WHERE s."milestoneId"=OLD."id" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL) THEN RAISE EXCEPTION 'Cannot block a milestone with active payment allocations'; END IF;
    IF (NEW."projectId" IS DISTINCT FROM OLD."projectId" OR NEW."tenantId" IS DISTINCT FROM OLD."tenantId") AND EXISTS (SELECT 1 FROM "public"."ProjectPaymentSchedule" s JOIN "public"."ProjectPaymentAllocation" a ON a."scheduleId"=s."id" AND a."tenantId"=s."tenantId" WHERE s."milestoneId"=OLD."id") THEN RAISE EXCEPTION 'Cannot reassign a milestone with allocation history'; END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS "ProjectPaymentAllocation_guard_insert_update" ON "public"."ProjectPaymentAllocation";
CREATE TRIGGER "ProjectPaymentAllocation_guard_insert_update" BEFORE INSERT OR UPDATE ON "public"."ProjectPaymentAllocation" FOR EACH ROW EXECUTE FUNCTION "public"."phase4b2_guard_allocation_write"();
DROP TRIGGER IF EXISTS "ProjectPaymentAllocation_guard_delete" ON "public"."ProjectPaymentAllocation";
CREATE TRIGGER "ProjectPaymentAllocation_guard_delete" BEFORE DELETE ON "public"."ProjectPaymentAllocation" FOR EACH ROW EXECUTE FUNCTION "public"."phase4b2_guard_allocation_delete"();

DROP TRIGGER IF EXISTS "Phase4B2_Payment_financial_guard" ON "public"."Payment";
CREATE TRIGGER "Phase4B2_Payment_financial_guard" BEFORE INSERT OR UPDATE OR DELETE ON "public"."Payment" FOR EACH ROW EXECUTE FUNCTION "public"."phase4b2_guard_parent_financial_change"();
DROP TRIGGER IF EXISTS "Phase4B2_Invoice_financial_guard" ON "public"."Invoice";
CREATE TRIGGER "Phase4B2_Invoice_financial_guard" BEFORE UPDATE ON "public"."Invoice" FOR EACH ROW EXECUTE FUNCTION "public"."phase4b2_guard_parent_financial_change"();
DROP TRIGGER IF EXISTS "Phase4B2_Schedule_financial_guard" ON "public"."ProjectPaymentSchedule";
CREATE TRIGGER "Phase4B2_Schedule_financial_guard" BEFORE INSERT OR UPDATE ON "public"."ProjectPaymentSchedule" FOR EACH ROW EXECUTE FUNCTION "public"."phase4b2_guard_parent_financial_change"();
DROP TRIGGER IF EXISTS "Phase4B2_Milestone_financial_guard" ON "public"."ProjectMilestone";
CREATE TRIGGER "Phase4B2_Milestone_financial_guard" BEFORE UPDATE ON "public"."ProjectMilestone" FOR EACH ROW EXECUTE FUNCTION "public"."phase4b2_guard_parent_financial_change"();

REVOKE ALL ON FUNCTION "public"."phase4b2_guard_allocation_write"() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION "public"."phase4b2_guard_allocation_delete"() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION "public"."phase4b2_guard_parent_financial_change"() FROM PUBLIC, anon, authenticated;
ROLLBACK;
