import fs from "fs";
import path from "path";
import { expect, test } from "@playwright/test";

const schemaPath = path.resolve(process.cwd(), "prisma/schema.prisma");
const migrationPath = path.resolve(
  process.cwd(),
  "prisma/migrations/20261221_projects_phase1_schema/migration.sql"
);
const backfillPath = path.resolve(
  process.cwd(),
  "prisma/migrations/20261221_projects_phase1_schema/backfill_won_deals.sql"
);

test.describe("Projects Phase 1: Schema & Migration Contract", () => {
  test("defines ProjectStatus with required 7 lifecycle states and no derived financial columns", () => {
    const schema = fs.readFileSync(schemaPath, "utf8");

    const statusMatch = schema.match(/enum ProjectStatus\s*\{([\s\S]*?)\}/);
    expect(statusMatch).not.toBeNull();
    const statuses = statusMatch![1]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    expect(statuses).toEqual([
      "NOT_STARTED",
      "IN_PROGRESS",
      "CLIENT_REVIEW",
      "ON_HOLD",
      "COMPLETED",
      "CLOSED",
      "CANCELLED",
    ]);

    const projectMatch = schema.match(/model Project\s*\{([\s\S]*?)\n\}/);
    expect(projectMatch).not.toBeNull();
    const projectBody = projectMatch![1];

    expect(projectBody).toMatch(/dealId\s+String\s+@unique/);
    expect(projectBody).toMatch(/@@unique\(\[id,\s*tenantId\]\)/);
    expect(projectBody).toMatch(/contractValue\s+Decimal\s+.*@db\.Decimal\(12,\s*2\)/);
    const defaultMigration = fs.readFileSync(path.resolve(process.cwd(),
      "prisma/migrations/20261222_projects_default_exclusive_gst/migration.sql"), "utf8");
    expect(defaultMigration).toContain('ALTER COLUMN "taxBasis" SET DEFAULT \'EXCLUSIVE_OF_TAX\'');
    expect(projectBody).toMatch(/taxBasis\s+ProjectTaxBasis\s+@default\(EXCLUSIVE_OF_TAX\)/);
    expect(projectBody).toMatch(/deliveredAt\s+DateTime\?/);
    expect(projectBody).toMatch(/completedAt\s+DateTime\?/);
    expect(projectBody).toMatch(/closedAt\s+DateTime\?/);

    // Must NOT store derived payment balances or statuses on Project (ignore comments)
    const projectCodeOnly = projectBody
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith("//"))
      .join("\n");
    expect(projectCodeOnly).not.toMatch(/\bpaidAmount\b/);
    expect(projectCodeOnly).not.toMatch(/\bbalanceAmount\b/);
    expect(projectCodeOnly).not.toMatch(/\bpaymentStatus\b/);
  });

  test("defines additive migration SQL with RLS, FORCE RLS, tenant policies, composite FKs, and idempotent backfill", () => {
    const migration = fs.readFileSync(migrationPath, "utf8");
    const backfill = fs.readFileSync(backfillPath, "utf8");

    expect(migration).not.toMatch(/\bDROP\s+(TABLE|COLUMN|TYPE)\b/i);
    expect(migration).toMatch(/^BEGIN;/m);
    expect(migration).toMatch(/^COMMIT;$/m);

    // RLS enabled and forced
    expect(migration).toMatch(/ALTER TABLE "public"\."Project" ENABLE ROW LEVEL SECURITY;/);
    expect(migration).toMatch(/ALTER TABLE "public"\."Project" FORCE ROW LEVEL SECURITY;/);
    expect(migration).toMatch(/ALTER TABLE "public"\."ProjectMilestone" ENABLE ROW LEVEL SECURITY;/);
    expect(migration).toMatch(/ALTER TABLE "public"\."ProjectMilestone" FORCE ROW LEVEL SECURITY;/);

    // Tenant isolation policies matching existing live DB helper conventions
    expect(migration).toMatch(/CREATE POLICY "tenant_isolation_project"/);
    expect(migration).toMatch(/CREATE POLICY "tenant_isolation_projectmilestone"/);
    expect(migration).toMatch(/"public"\."current_app_tenant"\(\)/);
    expect(migration).toMatch(/"public"\."is_app_super_admin"\(\)/);

    // Explicit privilege revocation for anon/authenticated
    expect(migration).toMatch(/REVOKE ALL ON TABLE "public"\."Project" FROM anon, authenticated;/);
    expect(migration).toMatch(/REVOKE ALL ON TABLE "public"\."ProjectMilestone" FROM anon, authenticated;/);

    // Tenant-consistent composite foreign keys
    expect(migration).toMatch(/CONSTRAINT "Project_id_tenantId_key" UNIQUE \("id", "tenantId"\)/);
    expect(migration).toMatch(/FOREIGN KEY \("projectId", "tenantId"\) REFERENCES "public"\."Project"\("id", "tenantId"\) ON DELETE CASCADE/);
    expect(migration).toMatch(/"Task_projectId_tenantId_fkey" FOREIGN KEY \("projectId", "tenantId"\) REFERENCES "public"\."Project"\("id", "tenantId"\) ON DELETE SET NULL \("projectId"\)/);
    expect(migration).toMatch(/"Invoice_projectId_tenantId_fkey" FOREIGN KEY \("projectId", "tenantId"\) REFERENCES "public"\."Project"\("id", "tenantId"\) ON DELETE SET NULL \("projectId"\)/);
    expect(migration).toMatch(/"TimelineEvent_projectId_tenantId_fkey" FOREIGN KEY \("projectId", "tenantId"\) REFERENCES "public"\."Project"\("id", "tenantId"\) ON DELETE SET NULL \("projectId"\)/);
    expect(migration).not.toMatch(/"TimelineEvent_projectId_tenantId_fkey"[\s\S]*ON DELETE CASCADE/);

    const schema = fs.readFileSync(schemaPath, "utf8");
    const timelineMatch = schema.match(/model TimelineEvent\s*\{([\s\S]*?)\n\}/);
    expect(timelineMatch).not.toBeNull();
    expect(timelineMatch![1]).toMatch(/project\s+Project\?\s+@relation\("TimelineProject",\s*fields:\s*\[projectId\],\s*references:\s*\[id\],\s*onDelete:\s*SetNull\)/);

    expect(migration).toMatch(/CREATE UNIQUE INDEX "Project_dealId_key"/);
    expect(migration).toMatch(/ALTER TABLE "public"\."Task" ADD COLUMN "projectId" TEXT;/);
    expect(migration).toMatch(/ALTER TABLE "public"\."Invoice" ADD COLUMN "projectId" TEXT;/);
    expect(migration).toMatch(/ALTER TABLE "public"\."TimelineEvent" ADD COLUMN "projectId" TEXT;/);

    expect(backfill).toMatch(/^BEGIN;/m);
    expect(backfill).toMatch(/^COMMIT;$/m);
    expect(backfill).toMatch(/ON CONFLICT \("dealId"\) DO NOTHING;/);
    expect(backfill).toMatch(/'UNSPECIFIED'::"public"\."ProjectTaxBasis"/);
    expect(backfill).toMatch(/i\."tenantId" = p\."tenantId"/);
    expect(backfill).toMatch(/tk\."tenantId" = p\."tenantId"/);
    expect(backfill).toMatch(/te\."tenantId" = p\."tenantId"/);
  });
});
