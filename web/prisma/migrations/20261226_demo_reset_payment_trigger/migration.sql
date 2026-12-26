-- Allows isolated demo workspace resets (`slug = 'simpluxe-demo'`, `isPlatformTenant = false`)
-- to cleanly delete Payment and ProjectPaymentAllocation rows ONLY when the caller sets the
-- transaction-local flag `app.simpluxe_demo_reset = 'true'`.
--
-- All other tenants, all non-demo rows, and all normal application writes keep the exact same
-- Phase 4B.2 immutability and integrity enforcement.

CREATE OR REPLACE FUNCTION "public"."phase4b2_guard_allocation_delete"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE p "public"."Payment"%ROWTYPE;
DECLARE target RECORD;
BEGIN
  IF current_setting('app.simpluxe_demo_reset', true) = 'true'
     AND EXISTS (
       SELECT 1 FROM "public"."Tenant" t
       WHERE t."id" = OLD."tenantId"
         AND t."slug" = 'simpluxe-demo'
         AND t."isPlatformTenant" = false
     ) THEN
    RETURN OLD;
  END IF;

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
      IF current_setting('app.simpluxe_demo_reset', true) = 'true'
         AND EXISTS (
           SELECT 1 FROM "public"."Tenant" t
           WHERE t."id" = OLD."tenantId"
             AND t."slug" = 'simpluxe-demo'
             AND t."isPlatformTenant" = false
         ) THEN
        RETURN OLD;
      END IF;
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

REVOKE ALL ON FUNCTION "public"."phase4b2_guard_allocation_delete"() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION "public"."phase4b2_guard_parent_financial_change"() FROM PUBLIC, anon, authenticated;
