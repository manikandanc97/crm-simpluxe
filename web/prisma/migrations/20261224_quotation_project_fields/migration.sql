ALTER TABLE "Quotation"
  ADD COLUMN "projectTitle" TEXT,
  ADD COLUMN "projectDescription" TEXT,
  ADD COLUMN "quotationDate" DATE,
  ALTER COLUMN "leadId" DROP NOT NULL;
