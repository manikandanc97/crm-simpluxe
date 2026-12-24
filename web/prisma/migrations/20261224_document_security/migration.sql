-- Backward-compatible document authenticity, integrity, and revision tracking fields.
-- Existing records remain untouched (NULL values indicate legacy pre-verification documents).

ALTER TABLE "Quotation"
  ADD COLUMN IF NOT EXISTS "revisionNumber" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "parentQuotationId" TEXT,
  ADD COLUMN IF NOT EXISTS "supersededAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "issuedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "verificationToken" TEXT,
  ADD COLUMN IF NOT EXISTS "verificationTokenHash" TEXT,
  ADD COLUMN IF NOT EXISTS "issuedSnapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "integrityHash" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Quotation_verificationTokenHash_key"
  ON "Quotation"("verificationTokenHash");

ALTER TABLE "Invoice"
  ADD COLUMN IF NOT EXISTS "issuedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "verificationToken" TEXT,
  ADD COLUMN IF NOT EXISTS "verificationTokenHash" TEXT,
  ADD COLUMN IF NOT EXISTS "issuedSnapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "integrityHash" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_verificationTokenHash_key"
  ON "Invoice"("verificationTokenHash");
