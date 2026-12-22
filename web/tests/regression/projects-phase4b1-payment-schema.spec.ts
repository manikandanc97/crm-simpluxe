import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const root = process.cwd();
const schema = fs.readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
const migration = fs.readFileSync(
  path.join(root, "prisma/migrations/20261222_projects_phase4b1_payment_schema/migration.sql"),
  "utf8"
);

test.describe("Projects Phase 4B.1 payment schema contract", () => {
  test("extends the existing Payment ledger with optional project/invoice links and payment type", () => {
    const payment = schema.match(/model Payment\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(payment).toMatch(/invoiceId\s+String\?/);
    expect(payment).toMatch(/projectId\s+String\?/);
    expect(payment).toMatch(/paymentType\s+ProjectPaymentType\?/);
    expect(payment).toMatch(/amount\s+Decimal\s+@default\(0\)\s+@db\.Decimal\(12, 2\)/);
    expect(schema).toMatch(/enum ProjectPaymentType\s*\{\s*ADVANCE\s+PARTIAL\s+MILESTONE\s+FINAL\s+OTHER\s*\}/);
  });

  test("defines decimal schedule/allocation models with tenant-scoped relationships", () => {
    const schedule = schema.match(/model ProjectPaymentSchedule\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
    const allocation = schema.match(/model ProjectPaymentAllocation\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(schedule).toMatch(/amount\s+Decimal\s+@db\.Decimal\(12, 2\)/);
    expect(schedule).toMatch(/project\s+Project\s+@relation\(fields:\s*\[projectId\]/);
    expect(allocation).toMatch(/amount\s+Decimal\s+@db\.Decimal\(12, 2\)/);
    expect(allocation).toMatch(/paymentId\s+String/);
    expect(allocation).toMatch(/invoiceId\s+String\?/);
    expect(allocation).toMatch(/scheduleId\s+String\?/);
  });

  test("migration is additive, transactional, idempotently backfills legacy invoice receipts, and protects allocations", () => {
    expect(migration).toMatch(/^BEGIN;/m);
    expect(migration).toMatch(/^COMMIT;$/m);
    expect(migration).not.toMatch(/\bDROP\s+(TABLE|COLUMN|TYPE)\b/i);
    expect(migration).toContain("ON CONFLICT (\"id\") DO NOTHING");
    expect(migration).toContain("ProjectPaymentAllocation_guard_insert_update");
    expect(migration).toContain("Allocations cannot exceed receipt amount");
    expect(migration).toContain("Invoice allocations cannot exceed invoice total");
    expect(migration).toContain("Schedule allocations cannot exceed scheduled amount");
    expect(migration).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migration).toContain("FORCE ROW LEVEL SECURITY");
    expect(migration).toContain("REVOKE ALL ON TABLE public.%I FROM anon, authenticated");
    expect(migration.indexOf("INSERT INTO \"public\".\"ProjectPaymentAllocation\"")).toBeLessThan(
      migration.indexOf("CREATE TRIGGER \"ProjectPaymentAllocation_guard_insert_update\"")
    );
    expect(migration).toContain("IF payment_row.\"projectId\" IS NULL AND target_project_id IS NOT NULL");
    expect(migration).toContain("WHERE \"invoiceId\" IS NOT NULL AND \"scheduleId\" IS NULL");
    expect(migration).toContain("FOR UPDATE");
    expect(migration).toContain("legacy payment references a missing invoice");
    expect(migration).toContain('CREATE TRIGGER "ProjectPaymentAllocation_guard_delete"');
    expect(migration).toContain("Cannot reverse allocations on a CLOSED project");
    expect(migration).toContain('REVOKE ALL ON FUNCTION "public"."guard_project_payment_allocation_delete"()');
  });

  test("legacy non-project receipts are preserved and allocations do not create a second cash source", () => {
    const migrationPaymentTable = migration.match(/ALTER TABLE \"public\"\.\"Payment\"([\s\S]*?);/)?.[1] ?? "";
    expect(migrationPaymentTable).toContain("ALTER COLUMN \"invoiceId\" DROP NOT NULL");
    expect(migrationPaymentTable).toContain("ADD COLUMN \"projectId\" TEXT");
    expect(migration).toContain("SELECT 'legacy-allocation-' || p.\"id\"");
    expect(schema).toMatch(/model ProjectPaymentAllocation\s*\{[\s\S]*?paymentId\s+String/);
    expect(schema).toMatch(/model Payment\s*\{[\s\S]*?allocations\s+ProjectPaymentAllocation\[\]/);
  });
});
