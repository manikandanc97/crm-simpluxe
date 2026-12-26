-- Classic Industry Standard Lead fields:
-- Add optional follow-up date and service required columns on Lead.
ALTER TABLE "Lead"
  ADD COLUMN IF NOT EXISTS "followUpAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "serviceRequired" TEXT;

CREATE INDEX IF NOT EXISTS "Lead_tenantId_followUpAt_idx"
  ON "Lead"("tenantId", "followUpAt");
