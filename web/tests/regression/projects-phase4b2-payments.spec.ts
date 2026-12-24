import fs from "node:fs";
import path from "node:path";
import { Prisma, ProjectTaxBasis } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { syncCustomerRevenue } from "@/lib/server/crm/customer-revenue";
import { computeProjectFinancials } from "@/lib/server/crm/project-financials";

import { computeInvoicePaymentSummary } from "@/lib/server/finance/invoice-helpers";
import { refreshInvoiceLedger } from "@/lib/server/finance/invoice-ledger";

const root = process.cwd();

test("project receipts count once, including standalone advances, and exclude reversed receipts", () => {
  const result = computeProjectFinancials({
    contractValue: "1000.00", taxBasis: ProjectTaxBasis.INCLUSIVE_OF_TAX, currency: "INR",
    invoices: [{ id: "i1", status: "SENT", totalAmount: "500", amount: "500", taxableAmount: "500", cgstAmount: "0", sgstAmount: "0", igstAmount: "0", otherTaxAmount: "0", payments: [{ id: "p1", amount: "100", status: "SUCCESS" }], paymentAllocations: [{ paymentId: "p2", amount: "50", payment: { amount: "50", status: "SUCCESS" } }] }],
    receipts: [
      { id: "p1", amount: "100", status: "SUCCESS" },
      { id: "p2", amount: "50", status: "SUCCESS" },
      { id: "p3", amount: "20", status: "REFUNDED", reversedAt: new Date() },
    ],
    // One allocation row can satisfy invoice and schedule plans without counting cash twice.
    allocationRows: [{ paymentId: "p2", invoiceId: "i1", amount: "50" }],
  });
  expect(result.receivedAmount).toBe("150.00");
  expect(result.outstandingAmount).toBe("350.00");
  expect(result.allocatedAmount).toBe("150.00");
  expect(result.remainingContractAmount).toBe("850.00");
});

test("payment deletion route preserves receipt history and requires an audited reversal reason", () => {
  const route = fs.readFileSync(path.join(root, "app/api/crm/payments/[paymentId]/route.ts"), "utf8");
  expect(route).toContain("z.string().trim().min(3)");
  expect(route).toContain('status: "REFUNDED"');
  expect(route).toContain('action: "PAYMENT_REVERSED"');
  expect(route).not.toContain("tx.payment.delete(");
});

test("project payment and schedule endpoints apply tenant-scoped guards and derived statuses", () => {
  const payments = fs.readFileSync(path.join(root, "app/api/crm/projects/[id]/payments/route.ts"), "utf8");
  const schedules = fs.readFileSync(path.join(root, "app/api/crm/projects/[id]/payment-schedules/route.ts"), "utf8");
  const allocations = fs.readFileSync(path.join(root, "app/api/crm/projects/[id]/allocations/route.ts"), "utf8");
  expect(payments).toContain("assertProjectNotClosedForFinancialMutation");
  expect(payments).toContain("tenantId: ctx.tenantId");
  expect(schedules).toContain('"PARTIALLY_PAID"');
  expect(schedules).toContain('"OVERDUE"');
  expect(allocations).toContain("isolationLevel: Prisma.TransactionIsolationLevel.Serializable");
});

test("corrective SQL separates receipt allocation domains and guards parents and deletes", () => {
  const migration = fs.readFileSync(path.join(root, "prisma/migrations/20261222_projects_phase4b2_payment_integrity/migration.sql"), "utf8");
  const preflight = fs.readFileSync(path.join(root, "tests/postgres/phase4b2-payment-preflight.sql"), "utf8");
  const baseline = fs.readFileSync(path.join(root, "tests/postgres/phase4b2-baseline.sql"), "utf8");
  expect(migration).toContain('"reversalReason" IS NOT NULL AND length(btrim("reversalReason")) > 0');
  expect(migration).toContain('a."invoiceId" IS NOT NULL');
  expect(migration).toContain('a."scheduleId" IS NOT NULL');
  expect(migration).toContain('r."status"=\'SUCCESS\' AND r."reversedAt" IS NULL');
  expect(migration).not.toContain("target_sum");
  expect(migration).toContain("Phase4B2_Payment_financial_guard");
  expect(migration).toContain("Phase4B2_Invoice_financial_guard");
  expect(migration).toContain("Phase4B2_Schedule_financial_guard");
  expect(migration).toContain("Phase4B2_Milestone_financial_guard");
  expect(migration).toContain("Successful or allocated receipts cannot be permanently deleted");
  expect(preflight).toContain('p."status"=\'SUCCESS\' AND p."reversedAt" IS NULL');
  expect(preflight).toContain("ProjectPaymentAllocation_guard_delete");
  expect(baseline).toContain("successful_payment_amount");
  expect(baseline).toContain("invoice_paid_amount");
});

test("reversed receipts cannot be reactivated or have reversal metadata changed", () => {
  const migration = fs.readFileSync(path.join(root, "prisma/migrations/20261222_projects_phase4b2_payment_integrity/migration.sql"), "utf8");
  expect(migration).toContain(`IF OLD."status"='REFUNDED' OR OLD."reversedAt" IS NOT NULL THEN`);
  expect(migration).toContain('NEW."reversalReason" IS DISTINCT FROM OLD."reversalReason"');
  expect(migration).toContain('NEW."reversedById" IS DISTINCT FROM OLD."reversedById"');
  expect(migration).toContain("Reversed receipt status and reversal metadata are immutable");
});

test("schedule insert checks an open project and same-tenant, same-project milestone without reading OLD", () => {
  const migration = fs.readFileSync(path.join(root, "prisma/migrations/20261222_projects_phase4b2_payment_integrity/migration.sql"), "utf8");
  const trigger = migration.match(/CREATE TRIGGER "Phase4B2_Schedule_financial_guard"([\s\S]*?);/)?.[1] ?? "";
  const insertGuard = migration.match(/ELSIF TG_TABLE_NAME='ProjectPaymentSchedule' THEN\s*IF TG_OP='INSERT' THEN([\s\S]*?)RETURN NEW;/)?.[1] ?? "";
  expect(trigger).toContain("BEFORE INSERT OR UPDATE");
  expect(insertGuard).toContain('"status"<>' + "'CLOSED'");
  expect(insertGuard).toContain('m."tenantId"=NEW."tenantId"');
  expect(insertGuard).toContain('m."projectId"=NEW."projectId"');
  expect(insertGuard).not.toContain("OLD.");
});

test("PL/pgSQL function bodies terminate with END semicolons and diagnostic SQL rolls back", () => {
  const migrationPath = path.join(root, "prisma/migrations/20261222_projects_phase4b2_payment_integrity/migration.sql");
  const diagnosticPath = path.join(root, "prisma/migrations/20261222_projects_phase4b2_payment_integrity/migration_diagnostic_rollback.sql");
  const migration = fs.readFileSync(migrationPath, "utf8");
  const diagnostic = fs.readFileSync(diagnosticPath, "utf8");
  const bodies = [...migration.matchAll(/LANGUAGE plpgsql AS \$\$([\s\S]*?)\$\$;/g)];
  expect(bodies).toHaveLength(3);
  expect(bodies.every(([, body]) => /\bEND;\s*$/.test(body ?? ""))).toBe(true);
  expect(migration).not.toContain("END $$;");
  expect(diagnostic).toBe(migration.replace(/COMMIT;\s*$/, "ROLLBACK;\n"));
});

test("shared financial aggregation separates independent invoice and schedule allocations without double-counting cash", () => {
  const result = computeProjectFinancials({
    contractValue: "10000", taxBasis: ProjectTaxBasis.INCLUSIVE_OF_TAX, currency: "INR", invoices: [{ id: "i", status: "SENT", totalAmount: "10000", amount: "10000", taxableAmount: "10000", cgstAmount: "0", sgstAmount: "0", igstAmount: "0", otherTaxAmount: "0", payments: [] }],
    receipts: [{ id: "p", amount: "5000", status: "SUCCESS" }],
    allocationRows: [{ paymentId: "p", invoiceId: "i", scheduleId: "s", amount: "5000", payment: { amount: "5000", status: "SUCCESS" } }],
  });
  expect(result.receivedAmount).toBe("5000.00");
  expect(result.invoiceAllocatedAmount).toBe("5000.00");
  expect(result.scheduleAllocatedAmount).toBe("5000.00");
  expect(result.invoiceUnallocatedAmount).toBe("0.00");
  expect(result.scheduleUnallocatedAmount).toBe("0.00");
  expect(result.allocatedAmount).toBe("5000.00");
  expect(result.unallocatedAmount).toBe("0.00");
});

test("legacy direct invoice receipts remain allocated once and reversed receipts are excluded", () => {
  const direct = computeProjectFinancials({
    contractValue: "10000", taxBasis: ProjectTaxBasis.INCLUSIVE_OF_TAX, currency: "INR", invoices: [{ id: "i", status: "SENT", totalAmount: "10000", amount: "10000", taxableAmount: "10000", cgstAmount: "0", sgstAmount: "0", igstAmount: "0", otherTaxAmount: "0", payments: [{ id: "p", amount: "4000", status: "SUCCESS" }], paymentAllocations: [{ paymentId: "p", invoiceId: "i", amount: "4000", payment: { amount: "4000", status: "SUCCESS" } }] }],
  });
  expect(direct.receivedAmount).toBe("4000.00");
  expect(direct.invoiceAllocatedAmount).toBe("4000.00");
  expect(direct.allocatedAmount).toBe("4000.00");
  const reversed = computeProjectFinancials({
    contractValue: "10000", taxBasis: ProjectTaxBasis.INCLUSIVE_OF_TAX, currency: "INR", invoices: [{ id: "i", status: "SENT", totalAmount: "10000", amount: "10000", taxableAmount: "10000", cgstAmount: "0", sgstAmount: "0", igstAmount: "0", otherTaxAmount: "0", payments: [{ id: "r", amount: "4000", status: "SUCCESS", reversedAt: new Date() }] }],
    receipts: [{ id: "r", amount: "4000", status: "SUCCESS", reversedAt: new Date() }],
    allocationRows: [{ paymentId: "r", invoiceId: "i", scheduleId: "s", amount: "4000", payment: { amount: "4000", status: "SUCCESS", reversedAt: new Date() } }],
  });
  expect(reversed.receivedAmount).toBe("0.00");
  expect(reversed.invoiceAllocatedAmount).toBe("0.00");
  expect(reversed.scheduleAllocatedAmount).toBe("0.00");
});

test("payment schedule activity events share the mutation transaction and preserve before/after details", () => {
  const root = process.cwd();
  const createRoute = fs.readFileSync(path.join(root, "app/api/crm/projects/[id]/payment-schedules/route.ts"), "utf8");
  const updateRoute = fs.readFileSync(path.join(root, "app/api/crm/projects/[id]/payment-schedules/[scheduleId]/route.ts"), "utf8");
  const activity = fs.readFileSync(path.join(root, "features/projects/components/ProjectActivityTab.tsx"), "utf8");
  expect(createRoute).toContain('action: "PAYMENT_SCHEDULE_CREATED"');
  expect(updateRoute).toContain('"PAYMENT_SCHEDULE_CANCELLED"');
  expect(updateRoute).toContain('tx.timelineEvent.create');
  expect(updateRoute).toContain("previousAmount: current.amount.toFixed(2)");
  expect(updateRoute).toContain("updatedAmount: next.amount.toFixed(2)");
  expect(updateRoute).toContain("previousDueDate: jsonDate(current.dueDate)");
  expect(updateRoute).toContain("changedFields");
  expect(activity).toContain("PAYMENT_SCHEDULE_");
  expect(activity).toContain("metadata.reason");
  expect(createRoute.indexOf("prisma.$transaction")).toBeLessThan(createRoute.indexOf("tx.timelineEvent.create"));
  expect(updateRoute.indexOf("prisma.$transaction")).toBeLessThan(updateRoute.indexOf("tx.timelineEvent.create"));
  expect(updateRoute.indexOf("const next = await tx.projectPaymentSchedule.update")).toBeLessThan(updateRoute.indexOf("tx.timelineEvent.create"));
  expect(updateRoute).not.toContain("prisma.timelineEvent.create");
});

test("server summary loads schedule allocation targets and active receipt status for the shared calculator", () => {
  const service = fs.readFileSync(path.join(process.cwd(), "lib/server/crm/project-financials.ts"), "utf8");
  expect(service).toContain("scheduleId: true");
  expect(service).toContain('status: "SUCCESS", reversedAt: null');
  expect(service).toContain("invoiceAllocatedAmount");
  expect(service).toContain("scheduleAllocatedAmount");
});

test("split allocations credit the full invoice without counting a receipt twice", () => {
  const payment = { amount: "200", status: "SUCCESS" };
  const allocations = [
    { id: "allocation-1", paymentId: "receipt", amount: "40", payment },
    { id: "allocation-2", paymentId: "receipt", amount: "60", payment },
  ];
  const invoice = {
    id: "invoice", status: "SENT", totalAmount: "500", amount: "500",
    taxableAmount: "500", cgstAmount: "0", sgstAmount: "0", igstAmount: "0",
    otherTaxAmount: "0", payments: [], paymentAllocations: allocations,
  };
  expect(computeInvoicePaymentSummary(invoice)).toMatchObject({
    paidAmount: 100, balanceAmount: 400, activePaymentsCount: 1,
  });
  expect(computeProjectFinancials({
    contractValue: "500", taxBasis: ProjectTaxBasis.INCLUSIVE_OF_TAX,
    currency: "INR", invoices: [invoice],
  })).toMatchObject({ receivedAmount: "200.00", outstandingAmount: "400.00" });
});

test("invoice ledger refresh restores the outstanding amount after an allocated advance is reversed", async () => {
  const invoice = {
    status: "PAID", totalAmount: new Prisma.Decimal(500), amount: new Prisma.Decimal(500),
    sentAt: new Date(), issuedAt: new Date(), paidAt: new Date(),
  };
  const updates: unknown[] = [];
  const tx = {
    invoice: {
      findFirst: async () => invoice,
      update: async (args: unknown) => { updates.push(args); },
    },
    payment: { aggregate: async () => ({ _sum: { amount: null } }) },
    projectPaymentAllocation: { aggregate: async () => ({ _sum: { amount: null } }) },
  } as unknown as Prisma.TransactionClient;

  await refreshInvoiceLedger(tx, "tenant", "invoice");

  expect(updates).toEqual([expect.objectContaining({
    where: { id: "invoice", tenantId: "tenant" },
    data: {
      status: "SENT", paidAt: null,
      paidAmount: new Prisma.Decimal(0), balanceAmount: new Prisma.Decimal(500),
    },
  })]);
  const route = fs.readFileSync(path.join(root, "app/api/crm/payments/[paymentId]/route.ts"), "utf8");
  expect(route).toContain('targets.set(`I:${allocation.invoiceId}`, "I")');
  expect(route).toContain("await refreshInvoiceLedger(tx, ctx.tenantId, affectedInvoiceId)");
});

test("project closure reads allocated receipts using the same ledger as project financials", () => {
  const projects = fs.readFileSync(path.join(root, "lib/server/crm/projects.ts"), "utf8");
  const close = projects.slice(
    projects.indexOf("export async function closeProjectForTenant"),
    projects.indexOf("export async function reopenProjectForTenant"),
  );
  expect(close).toContain("await getProjectFinancialSummaryForTenant(tx, ctx.tenantId, projectId)");
  expect(close.indexOf("await lockProjectRow")).toBeLessThan(close.indexOf("await getProjectFinancialSummaryForTenant"));
  expect(close).toContain('"CONTRACT_NOT_SETTLED"');
});

test("customer revenue acquires the row lock before summing the active receipt ledger", async () => {
  const calls: string[] = [];
  const amount = new Prisma.Decimal("150.01");
  const tx = {
    $queryRaw: async (parts: TemplateStringsArray, ...params: unknown[]) => {
      calls.push("lock");
      expect(parts.join("?")).toContain("FOR NO KEY UPDATE");
      expect(params).toEqual(["customer", "tenant"]);
      return [{ id: "customer" }];
    },
    payment: {
      aggregate: async (args: unknown) => {
        calls.push("aggregate");
        expect(args).toEqual({
          where: {
            tenantId: "tenant", status: "SUCCESS", reversedAt: null,
            OR: [
              { invoice: { customerId: "customer", tenantId: "tenant" } },
              { project: { customerId: "customer", tenantId: "tenant" } },
            ],
          },
          _sum: { amount: true },
        });
        return { _sum: { amount } };
      },
    },
    customer: {
      update: async (args: unknown) => {
        calls.push("update");
        expect(args).toEqual({
          where: { id: "customer", tenantId: "tenant" },
          data: { revenue: amount },
        });
      },
    },
  } as unknown as Prisma.TransactionClient;

  await expect(syncCustomerRevenue(tx, "tenant", "customer")).resolves.toEqual(amount);
  expect(calls).toEqual(["lock", "aggregate", "update"]);
});
