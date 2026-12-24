import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("dashboard collected revenue uses active receipts and actual payment dates", () => {
  const source = read("lib/server/insights/dashboard.ts");
  expect(source).toContain('FROM "Payment"');
  expect(source).toContain('"status" = \'SUCCESS\'');
  expect(source).toContain('"reversedAt" IS NULL');
  expect(source).toContain('"paymentDate" >= ${currentStart}');
  expect(source).toContain('"paymentDate" < ${nextStart}');
  expect(source).toContain('p."paymentDate" >= b.b_start AND p."paymentDate" < b.b_end');
  expect(source).toContain("WITH active_target AS");
  expect(source).toContain('FROM "RevenueTarget"');
  expect(source).toContain('p."status" = \'SUCCESS\'');
  expect(source).toContain('p."reversedAt" IS NULL');
  expect(source).toContain('p."paymentDate" >= t."startDate"');
  expect(source).toContain('p."paymentDate" <= t."endDate"');
  expect(source).toContain("AS actual_revenue");
});

test("reports revenue trend and target use collected receipts without changing deal metrics", () => {
  const source = read("lib/server/insights/reports.ts");
  expect(source).toContain('FROM "Payment"');
  expect(source).toContain('"paymentDate" >= ${start}');
  expect(source).toContain("WITH active_target AS");
  expect(source).toContain('FROM "RevenueTarget"');
  expect(source).toContain('p."status" = \'SUCCESS\'');
  expect(source).toContain('p."reversedAt" IS NULL');
  expect(source).toContain('p."paymentDate" >= t."startDate"');
  expect(source).toContain('p."paymentDate" <= t."endDate"');
  expect(source).toContain("AS actual_revenue");
  expect(source).toContain("Number(revenueTargetRow.actual_revenue || 0)");
  expect(source).toContain("wonDealValue");
  expect(source).toContain('title: "Revenue"');
  expect(source).toContain('title: "Collected Revenue"');
});

test("financial overview and collections use tenant schedules with active allocations", () => {
  const dashboard = read("lib/server/insights/dashboard.ts");
  const financialWidget = read("features/dashboard/components/FinancialOverviewWidget.tsx");
  const collectionsWidget = read("features/dashboard/components/UpcomingCollectionsWidget.tsx");
  expect(dashboard).toContain('FROM "ProjectPaymentSchedule" s JOIN "Project" p');
  expect(dashboard).toContain('pay."status" = \'SUCCESS\' AND pay."reversedAt" IS NULL');
  expect(dashboard).toContain('s."status" <> \'CANCELLED\'');
  expect(dashboard).toContain('AS upcoming_collections');
  expect(dashboard).toContain('AS overdue_collections');
  expect(financialWidget).toMatch(/key: "upcoming",\s+label: "Upcoming collections",\s+value: summary\?\.upcomingCollectionTotal/);
  expect(financialWidget).toMatch(/key: "overdue",\s+label: "Overdue collections",\s+value: summary\?\.overdueCollectionTotal/);
  expect(collectionsWidget).toContain("/projects/${encodeURIComponent(row.project_id)}?tab=payments");
});

test("dashboard adds project activity while preserving the Projects popup payment tab link", () => {
  const dashboard = read("lib/server/insights/dashboard.ts");
  const projectsPage = read("app/(dashboard)/projects/page.tsx");
  const dialog = read("features/projects/components/ProjectDetailDialog.tsx");
  expect(dashboard).toContain('"PAYMENT_REVERSED"');
  expect(dashboard).toContain('"PAYMENT_SCHEDULE_UPDATED"');
  expect(projectsPage).toContain('params.tab === "payments"');
  expect(dialog).toContain("initialTab={initialTab}");
});
