-- Projects Phase 1: Additive Schema Migration
-- Safe & non-destructive:
--   - Does NOT drop or alter any existing data or enums.
--   - Reuses Invoice and Payment as sole financial sources of truth (no derived balance/status columns).
--   - Enables & FORCES RLS on new tables with tenant_isolation_* policies matching live DB conventions.
--   - Enforces DB-level tenant consistency via composite ("projectId", "tenantId") foreign keys.
--   - Explicitly revokes anon/authenticated privileges (defense in depth).
--   - Backfill for existing WON deals is provided separately in backfill_won_deals.sql (do NOT auto-run here).

BEGIN;

-- 1. Enums
CREATE TYPE "public"."ProjectStatus" AS ENUM (
  'NOT_STARTED',
  'IN_PROGRESS',
  'CLIENT_REVIEW',
  'ON_HOLD',
  'COMPLETED',
  'CLOSED',
  'CANCELLED'
);

CREATE TYPE "public"."ProjectTaxBasis" AS ENUM (
  'UNSPECIFIED',
  'EXCLUSIVE_OF_TAX',
  'INCLUSIVE_OF_TAX'
);

CREATE TYPE "public"."MilestoneStatus" AS ENUM (
  'PENDING',
  'IN_PROGRESS',
  'COMPLETED',
  'BLOCKED'
);

-- 2. Project table
CREATE TABLE "public"."Project" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "dealId" TEXT NOT NULL,
  "companyId" TEXT,
  "customerId" TEXT,
  "ownerId" TEXT,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "contractValue" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "taxBasis" "public"."ProjectTaxBasis" NOT NULL DEFAULT 'UNSPECIFIED',
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" "public"."ProjectStatus" NOT NULL DEFAULT 'NOT_STARTED',
  "startDate" TIMESTAMP(3),
  "deadline" TIMESTAMP(3),
  "deliveredAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Project_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Project_id_tenantId_key" UNIQUE ("id", "tenantId")
);

CREATE UNIQUE INDEX "Project_dealId_key" ON "public"."Project"("dealId");
CREATE INDEX "Project_tenantId_idx" ON "public"."Project"("tenantId");
CREATE INDEX "Project_tenantId_deletedAt_idx" ON "public"."Project"("tenantId", "deletedAt");
CREATE INDEX "Project_tenantId_status_idx" ON "public"."Project"("tenantId", "status");
CREATE INDEX "Project_tenantId_deletedAt_status_idx" ON "public"."Project"("tenantId", "deletedAt", "status");
CREATE INDEX "Project_tenantId_ownerId_idx" ON "public"."Project"("tenantId", "ownerId");
CREATE INDEX "Project_tenantId_companyId_idx" ON "public"."Project"("tenantId", "companyId");
CREATE INDEX "Project_tenantId_customerId_idx" ON "public"."Project"("tenantId", "customerId");
CREATE INDEX "Project_tenantId_deadline_idx" ON "public"."Project"("tenantId", "deadline");

ALTER TABLE "public"."Project"
  ADD CONSTRAINT "Project_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "Project_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "public"."Deal"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Project_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."Company"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Project_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. ProjectMilestone table
CREATE TABLE "public"."ProjectMilestone" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "dueDate" TIMESTAMP(3),
  "status" "public"."MilestoneStatus" NOT NULL DEFAULT 'PENDING',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ProjectMilestone_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProjectMilestone_tenantId_idx" ON "public"."ProjectMilestone"("tenantId");
CREATE INDEX "ProjectMilestone_tenantId_projectId_idx" ON "public"."ProjectMilestone"("tenantId", "projectId");
CREATE INDEX "ProjectMilestone_projectId_sortOrder_idx" ON "public"."ProjectMilestone"("projectId", "sortOrder");
CREATE INDEX "ProjectMilestone_tenantId_status_idx" ON "public"."ProjectMilestone"("tenantId", "status");
CREATE INDEX "ProjectMilestone_tenantId_dueDate_idx" ON "public"."ProjectMilestone"("tenantId", "dueDate");

ALTER TABLE "public"."ProjectMilestone"
  ADD CONSTRAINT "ProjectMilestone_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ProjectMilestone_projectId_tenantId_fkey" FOREIGN KEY ("projectId", "tenantId") REFERENCES "public"."Project"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. Nullable projectId links on Task, Invoice, TimelineEvent (tenant-consistent composite FKs; MATCH SIMPLE permits NULL projectId)
ALTER TABLE "public"."Task" ADD COLUMN "projectId" TEXT;
CREATE INDEX "Task_projectId_idx" ON "public"."Task"("projectId");
CREATE INDEX "Task_tenantId_projectId_idx" ON "public"."Task"("tenantId", "projectId");
ALTER TABLE "public"."Task"
  ADD CONSTRAINT "Task_projectId_tenantId_fkey" FOREIGN KEY ("projectId", "tenantId") REFERENCES "public"."Project"("id", "tenantId") ON DELETE SET NULL ("projectId") ON UPDATE CASCADE;

ALTER TABLE "public"."Invoice" ADD COLUMN "projectId" TEXT;
CREATE INDEX "Invoice_projectId_idx" ON "public"."Invoice"("projectId");
CREATE INDEX "Invoice_tenantId_projectId_idx" ON "public"."Invoice"("tenantId", "projectId");
ALTER TABLE "public"."Invoice"
  ADD CONSTRAINT "Invoice_projectId_tenantId_fkey" FOREIGN KEY ("projectId", "tenantId") REFERENCES "public"."Project"("id", "tenantId") ON DELETE SET NULL ("projectId") ON UPDATE CASCADE;

ALTER TABLE "public"."TimelineEvent" ADD COLUMN "projectId" TEXT;
CREATE INDEX "TimelineEvent_projectId_idx" ON "public"."TimelineEvent"("projectId");
-- PG 15+ column-list ON DELETE SET NULL ("projectId") preserves NOT NULL tenantId and audit history.
-- Note: Prisma PSL cannot express column-list SET NULL directly; schema.prisma mirrors this with onDelete: SetNull.
ALTER TABLE "public"."TimelineEvent"
  ADD CONSTRAINT "TimelineEvent_projectId_tenantId_fkey" FOREIGN KEY ("projectId", "tenantId") REFERENCES "public"."Project"("id", "tenantId") ON DELETE SET NULL ("projectId") ON UPDATE CASCADE;

-- 5. Defense-in-depth RLS enablement, FORCE RLS, tenant isolation policies, and explicit revokes
ALTER TABLE "public"."Project" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Project" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_project"
  ON "public"."Project"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (("tenantId" = "public"."current_app_tenant"()) OR "public"."is_app_super_admin"())
  WITH CHECK (("tenantId" = "public"."current_app_tenant"()) OR "public"."is_app_super_admin"());

ALTER TABLE "public"."ProjectMilestone" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ProjectMilestone" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_projectmilestone"
  ON "public"."ProjectMilestone"
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (("tenantId" = "public"."current_app_tenant"()) OR "public"."is_app_super_admin"())
  WITH CHECK (("tenantId" = "public"."current_app_tenant"()) OR "public"."is_app_super_admin"());

REVOKE ALL ON TABLE "public"."Project" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."ProjectMilestone" FROM anon, authenticated;

COMMIT;
