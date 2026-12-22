-- Non-destructive Deal Pipeline simplification migration.
-- Preserves all records, amounts, relationships, and timeline history.
-- Retains legacy NEW/QUALIFIED enum values in Postgres to avoid destructive enum recreation.

-- Update column default for new deals to PROPOSAL
ALTER TABLE "Deal"
  ALTER COLUMN "stage" SET DEFAULT 'PROPOSAL'::"DealStage";

-- Migrate existing NEW and QUALIFIED deals to PROPOSAL
UPDATE "Deal"
SET "stage" = 'PROPOSAL'::"DealStage"
WHERE "stage" IN ('NEW'::"DealStage", 'QUALIFIED'::"DealStage");
