ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "quotationTheme" JSONB;

ALTER TABLE "Quotation"
  ADD COLUMN IF NOT EXISTS "brandingSnapshot" JSONB;
