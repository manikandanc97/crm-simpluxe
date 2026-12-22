-- Read-only post-deployment integrity verification.
-- Run with: prisma db execute --file=tests/postgres/phase4b2-payment-preflight.sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
DO $$
DECLARE missing TEXT;
DECLARE bad_count BIGINT;
BEGIN
  SELECT string_agg(x.name, ', ' ORDER BY x.name) INTO missing FROM
    (VALUES ('ProjectPaymentAllocation_guard_insert_update'), ('ProjectPaymentAllocation_guard_delete'), ('Phase4B2_Payment_financial_guard'), ('Phase4B2_Invoice_financial_guard'), ('Phase4B2_Schedule_financial_guard'), ('Phase4B2_Milestone_financial_guard')) x(name)
  WHERE NOT EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.tgname=x.name AND NOT t.tgisinternal);
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing integrity triggers: %', missing; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='Payment_reversal_fields_check') THEN RAISE EXCEPTION 'Missing reversal reason constraint'; END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('Payment','Invoice','Project','ProjectPaymentSchedule','ProjectPaymentAllocation') AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)) THEN RAISE EXCEPTION 'RLS/FORCE RLS is missing on a financial table'; END IF;

  -- Invoice and schedule domains are independent per receipt; one row having
  -- both targets participates once in each domain, while receipt cash is the
  -- Payment amount and never the sum of both domains.
  SELECT count(*) INTO bad_count FROM (
    SELECT a."paymentId" FROM public."ProjectPaymentAllocation" a JOIN public."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId"
    WHERE a."invoiceId" IS NOT NULL AND p."status"='SUCCESS' AND p."reversedAt" IS NULL
    GROUP BY a."paymentId",p."amount" HAVING sum(a."amount")>p."amount"
  ) q;
  IF bad_count>0 THEN RAISE EXCEPTION '% receipts exceed invoice allocation capacity',bad_count; END IF;
  SELECT count(*) INTO bad_count FROM (
    SELECT a."paymentId" FROM public."ProjectPaymentAllocation" a JOIN public."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId"
    WHERE a."scheduleId" IS NOT NULL AND p."status"='SUCCESS' AND p."reversedAt" IS NULL
    GROUP BY a."paymentId",p."amount" HAVING sum(a."amount")>p."amount"
  ) q;
  IF bad_count>0 THEN RAISE EXCEPTION '% receipts exceed schedule allocation capacity',bad_count; END IF;
  SELECT count(*) INTO bad_count FROM (
    SELECT i."id" FROM public."Invoice" i
    WHERE (SELECT COALESCE(sum(p."amount"),0) FROM public."Payment" p WHERE p."invoiceId"=i."id" AND p."tenantId"=i."tenantId" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL)
      + (SELECT COALESCE(sum(a."amount"),0) FROM public."ProjectPaymentAllocation" a JOIN public."Payment" ap ON ap."id"=a."paymentId" AND ap."tenantId"=a."tenantId" WHERE a."invoiceId"=i."id" AND a."tenantId"=i."tenantId" AND ap."status"='SUCCESS' AND ap."reversedAt" IS NULL AND ap."invoiceId" IS DISTINCT FROM i."id") > i."totalAmount"
  ) q;
  IF bad_count>0 THEN RAISE EXCEPTION '% invoices exceed effective receipt limits',bad_count; END IF;
  SELECT count(*) INTO bad_count FROM (
    SELECT s."id" FROM public."ProjectPaymentSchedule" s JOIN public."ProjectPaymentAllocation" a ON a."scheduleId"=s."id" AND a."tenantId"=s."tenantId" JOIN public."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId" AND p."status"='SUCCESS' AND p."reversedAt" IS NULL GROUP BY s."id",s."amount" HAVING sum(a."amount")>s."amount"
  ) q;
  IF bad_count>0 THEN RAISE EXCEPTION '% schedules exceed effective receipt limits',bad_count; END IF;
  IF EXISTS (SELECT 1 FROM public."ProjectPaymentAllocation" a JOIN public."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId" JOIN public."ProjectPaymentSchedule" s ON s."id"=a."scheduleId" AND s."tenantId"=a."tenantId" WHERE a."scheduleId" IS NOT NULL AND p."projectId" IS DISTINCT FROM s."projectId") THEN RAISE EXCEPTION 'Cross-project schedule allocation found'; END IF;
  IF EXISTS (SELECT 1 FROM public."ProjectPaymentAllocation" a JOIN public."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId" WHERE a."invoiceId" IS NOT NULL AND p."invoiceId" IS NOT NULL AND p."invoiceId"<>a."invoiceId") THEN RAISE EXCEPTION 'Invoice-linked receipt is allocated to a different invoice'; END IF;
  IF EXISTS (SELECT 1 FROM public."ProjectPaymentAllocation" WHERE "amount"<=0 OR ("invoiceId" IS NULL AND "scheduleId" IS NULL)) THEN RAISE EXCEPTION 'Invalid allocation row found'; END IF;
  IF EXISTS (SELECT 1 FROM public."Payment" WHERE ("reversedAt" IS NULL AND ("reversalReason" IS NOT NULL OR "reversedById" IS NOT NULL)) OR ("reversedAt" IS NOT NULL AND ("reversalReason" IS NULL OR length(btrim("reversalReason"))=0 OR "status"<>'REFUNDED'))) THEN RAISE EXCEPTION 'Invalid reversal audit fields found'; END IF;
END $$;
SELECT count(*) AS preserved_inactive_allocation_rows
FROM public."ProjectPaymentAllocation" a JOIN public."Payment" p ON p."id"=a."paymentId" AND p."tenantId"=a."tenantId"
WHERE p."status"<>'SUCCESS' OR p."reversedAt" IS NOT NULL;
ROLLBACK;
