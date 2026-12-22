-- Read-only snapshot to capture before applying Phase 4B.2.
-- Run with: prisma db execute --file=tests/postgres/phase4b2-baseline.sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT 'payments' AS metric, count(*)::numeric AS value FROM public."Payment"
UNION ALL SELECT 'successful_payment_amount', COALESCE(sum("amount"),0) FROM public."Payment" WHERE "status"='SUCCESS'
UNION ALL SELECT 'invoice_linked_success_amount', COALESCE(sum("amount"),0) FROM public."Payment" WHERE "status"='SUCCESS' AND "invoiceId" IS NOT NULL
UNION ALL SELECT 'project_linked_success_amount', COALESCE(sum("amount"),0) FROM public."Payment" WHERE "status"='SUCCESS' AND "projectId" IS NOT NULL
UNION ALL SELECT 'allocation_rows', count(*)::numeric FROM public."ProjectPaymentAllocation"
UNION ALL SELECT 'allocation_amount_rows', COALESCE(sum("amount"),0) FROM public."ProjectPaymentAllocation"
UNION ALL SELECT 'invoice_total_amount', COALESCE(sum("totalAmount"),0) FROM public."Invoice"
UNION ALL SELECT 'invoice_paid_amount', COALESCE(sum("paidAmount"),0) FROM public."Invoice";
ROLLBACK;
