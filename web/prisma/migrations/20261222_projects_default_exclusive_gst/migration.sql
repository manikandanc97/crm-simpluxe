BEGIN;

ALTER TABLE "Project"
  ALTER COLUMN "taxBasis" SET DEFAULT 'EXCLUSIVE_OF_TAX'::"ProjectTaxBasis";

WITH changed AS (
  UPDATE "Project" p
  SET "taxBasis" = 'EXCLUSIVE_OF_TAX'::"ProjectTaxBasis",
      "updatedAt" = NOW()
  WHERE p."taxBasis" = 'UNSPECIFIED'::"ProjectTaxBasis"
    AND p."deletedAt" IS NULL
  RETURNING p."id", p."tenantId"
)
INSERT INTO "TimelineEvent" ("id", "tenantId", "projectId", "action", "description", "metadata", "createdAt")
SELECT gen_random_uuid()::text, c."tenantId", c."id", 'PROJECT_TAX_BASIS_DEFAULTED',
       'GST basis set to Exclusive of GST as the organization default.',
       jsonb_build_object('previousTaxBasis', 'UNSPECIFIED', 'updatedTaxBasis', 'EXCLUSIVE_OF_TAX'), NOW()
FROM changed c;

COMMIT;
