-- P1 + P2 Database Index Optimization (idempotent, non-destructive to table data).
-- P1: Add missing foreign-key and tenant-scoped lookup indexes.
-- P2: Drop redundant single-column/prefix indexes already covered by UNIQUE/PK or composite indexes.
-- Note: For very large production tables (>1M rows), run CREATE/DROP INDEX CONCURRENTLY
-- manually outside a transaction block.

-- =============================================================================
-- P1: Missing Foreign Key & Tenant Lookup Indexes
-- =============================================================================

-- TenantUser
CREATE INDEX IF NOT EXISTS "TenantUser_roleId_idx"
  ON "public"."TenantUser" ("roleId");
CREATE INDEX IF NOT EXISTS "TenantUser_reportingManagerId_idx"
  ON "public"."TenantUser" ("reportingManagerId");

-- Customer & Lead company joins
CREATE INDEX IF NOT EXISTS "Customer_tenantId_companyId_idx"
  ON "public"."Customer" ("tenantId", "companyId");
CREATE INDEX IF NOT EXISTS "Lead_tenantId_companyId_idx"
  ON "public"."Lead" ("tenantId", "companyId");

-- Task related-record foreign keys
CREATE INDEX IF NOT EXISTS "Task_tenantId_relatedDealId_idx"
  ON "public"."Task" ("tenantId", "relatedDealId");
CREATE INDEX IF NOT EXISTS "Task_tenantId_relatedMeetingId_idx"
  ON "public"."Task" ("tenantId", "relatedMeetingId");
CREATE INDEX IF NOT EXISTS "Task_tenantId_relatedQuotationId_idx"
  ON "public"."Task" ("tenantId", "relatedQuotationId");

-- Deal -> Lead lookup
CREATE INDEX IF NOT EXISTS "Deal_tenantId_leadId_idx"
  ON "public"."Deal" ("tenantId", "leadId");

-- Quotation -> Deal & revision parent lookups
CREATE INDEX IF NOT EXISTS "Quotation_tenantId_dealId_idx"
  ON "public"."Quotation" ("tenantId", "dealId");
CREATE INDEX IF NOT EXISTS "Quotation_parentQuotationId_idx"
  ON "public"."Quotation" ("parentQuotationId");

-- Invoice -> Quotation lookup
CREATE INDEX IF NOT EXISTS "Invoice_tenantId_quotationId_idx"
  ON "public"."Invoice" ("tenantId", "quotationId");

-- Meeting -> Deal lookup
CREATE INDEX IF NOT EXISTS "Meeting_tenantId_dealId_idx"
  ON "public"."Meeting" ("tenantId", "dealId");

-- Attachment -> Task cascade delete index
CREATE INDEX IF NOT EXISTS "Attachment_taskId_idx"
  ON "public"."Attachment" ("taskId");

-- TimelineEvent cascade delete foreign keys
CREATE INDEX IF NOT EXISTS "TimelineEvent_dealId_idx"
  ON "public"."TimelineEvent" ("dealId");
CREATE INDEX IF NOT EXISTS "TimelineEvent_companyId_idx"
  ON "public"."TimelineEvent" ("companyId");
CREATE INDEX IF NOT EXISTS "TimelineEvent_customerId_idx"
  ON "public"."TimelineEvent" ("customerId");
CREATE INDEX IF NOT EXISTS "TimelineEvent_taskId_idx"
  ON "public"."TimelineEvent" ("taskId");

-- =============================================================================
-- P2: Drop Redundant Duplicate / Leftmost-Prefix Indexes
-- =============================================================================

-- Exact duplicates of UNIQUE / PRIMARY KEY indexes
DROP INDEX IF EXISTS "public"."UserSession_sessionId_idx";
DROP INDEX IF EXISTS "public"."RolePermission_roleId_idx";

-- Redundant tenantId-only indexes covered by UNIQUE(tenantId, ...) or composite indexes
DROP INDEX IF EXISTS "public"."TenantUser_tenantId_idx";
DROP INDEX IF EXISTS "public"."Quotation_tenantId_idx";
DROP INDEX IF EXISTS "public"."Invoice_tenantId_idx";
DROP INDEX IF EXISTS "public"."Payment_tenantId_idx";
DROP INDEX IF EXISTS "public"."Meeting_tenantId_idx";
DROP INDEX IF EXISTS "public"."Notification_tenantId_idx";
DROP INDEX IF EXISTS "public"."TimelineEvent_tenantId_idx";
DROP INDEX IF EXISTS "public"."Project_tenantId_idx";
DROP INDEX IF EXISTS "public"."ProjectMilestone_tenantId_idx";
DROP INDEX IF EXISTS "public"."Deal_tenantId_idx";

-- Redundant leftmost-prefix composite indexes
DROP INDEX IF EXISTS "public"."Notification_tenantId_userId_idx";
DROP INDEX IF EXISTS "public"."Meeting_tenantId_assignedToId_idx";
DROP INDEX IF EXISTS "public"."Customer_tenantId_deletedAt_idx";
DROP INDEX IF EXISTS "public"."Lead_tenantId_deletedAt_idx";
DROP INDEX IF EXISTS "public"."Task_tenantId_deletedAt_idx";
DROP INDEX IF EXISTS "public"."Project_tenantId_deletedAt_idx";
DROP INDEX IF EXISTS "public"."Deal_tenantId_deletedAt_idx";
DROP INDEX IF EXISTS "public"."Deal_tenantId_deletedAt_stage_idx";
