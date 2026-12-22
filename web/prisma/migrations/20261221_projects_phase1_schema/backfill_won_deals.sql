-- Idempotent WON-deal -> Project backfill script (REVIEW BEFORE EXECUTING; DO NOT AUTO-RUN ON PROD)
--
-- Notes:
--   1. Creates exactly one Project per active (deletedAt IS NULL) Deal with stage = 'WON'.
--   2. Uses ON CONFLICT ("dealId") DO NOTHING so re-running is completely safe and idempotent.
--   3. Preserves historical records: does NOT mutate Deal, Invoice, Payment, Task, or TimelineEvent statuses.
--   4. Defaults taxBasis to 'UNSPECIFIED' and status to 'NOT_STARTED' because existing WON deals
--      have ambiguous GST basis (e.g., deal value vs invoiced taxable+GST totals) and 4 of 6 have
--      Deal.status = 'OPEN' despite stage = 'WON'.
--   5. Links existing tenant-matching Invoices, Tasks, and TimelineEvents with dealId = Project.dealId
--      only when their projectId is currently NULL (preserves any manual links).

BEGIN;

INSERT INTO "public"."Project" (
  "id",
  "tenantId",
  "dealId",
  "companyId",
  "customerId",
  "ownerId",
  "name",
  "description",
  "contractValue",
  "taxBasis",
  "currency",
  "status",
  "createdAt",
  "updatedAt"
)
SELECT
  gen_random_uuid()::text,
  d."tenantId",
  d."id",
  d."companyId",
  d."customerId",
  d."ownerId",
  d."name",
  d."description",
  d."value",
  'UNSPECIFIED'::"public"."ProjectTaxBasis",
  COALESCE(t."currency", 'INR'),
  'NOT_STARTED'::"public"."ProjectStatus",
  d."createdAt",
  NOW()
FROM "public"."Deal" d
JOIN "public"."Tenant" t ON t."id" = d."tenantId"
WHERE d."stage" = 'WON'::"public"."DealStage"
  AND d."deletedAt" IS NULL
ON CONFLICT ("dealId") DO NOTHING;

-- Backfill nullable projectId links on tenant-matching records only
UPDATE "public"."Invoice" i
SET "projectId" = p."id"
FROM "public"."Project" p
WHERE i."dealId" = p."dealId"
  AND i."tenantId" = p."tenantId"
  AND i."projectId" IS NULL;

UPDATE "public"."Task" tk
SET "projectId" = p."id"
FROM "public"."Project" p
WHERE tk."relatedDealId" = p."dealId"
  AND tk."tenantId" = p."tenantId"
  AND tk."projectId" IS NULL;

UPDATE "public"."TimelineEvent" te
SET "projectId" = p."id"
FROM "public"."Project" p
WHERE te."dealId" = p."dealId"
  AND te."tenantId" = p."tenantId"
  AND te."projectId" IS NULL;

COMMIT;
