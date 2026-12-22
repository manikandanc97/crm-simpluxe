import { Prisma, PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

const prisma = new PrismaClient();
const marker = "__PHASE4B2_LIVE_FIXTURE__";
const fixtureSlugs = ["phase4b2-live-fixture-a", "phase4b2-live-fixture-b"] as const;
type Fixture = { tenantId: string; projectId: string; invoiceId: string; scheduleId: string; paymentId: string; largePaymentIds: string[]; reversalPaymentId: string };
let a: Fixture;
let b: Pick<Fixture, "tenantId" | "projectId" | "invoiceId">;

async function seedTenant(slug: string, label: string, withReceipt: boolean) {
  const name = `${marker}${label}`;
  let tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true, name: true } });
  if (tenant && tenant.name !== name) throw new Error(`Reserved live-test tenant slug collision: ${slug}`);
  tenant ??= await prisma.tenant.create({ data: { slug, name }, select: { id: true, name: true } });

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`phase4b2_fixture_${slug}`}))`;
    let project = await tx.project.findFirst({ where: { tenantId: tenant.id, name: `${name} Project` }, select: { id: true } });
    if (!project) {
      const deal = await tx.deal.create({ data: { tenantId: tenant.id, name: `${name} Deal`, value: new Prisma.Decimal(25_000) }, select: { id: true } });
      project = await tx.project.create({ data: { tenantId: tenant.id, dealId: deal.id, name: `${name} Project`, contractValue: new Prisma.Decimal(25_000) }, select: { id: true } });
    }
    let invoice = await tx.invoice.findFirst({ where: { tenantId: tenant.id, invoiceNumber: `${label}-INV` }, select: { id: true } });
    if (!invoice) invoice = await tx.invoice.create({ data: { tenantId: tenant.id, projectId: project.id, invoiceNumber: `${label}-INV`, status: "SENT", amount: new Prisma.Decimal(25_000), totalAmount: new Prisma.Decimal(25_000), balanceAmount: new Prisma.Decimal(25_000) }, select: { id: true } });

    let scheduleId = "";
    if (withReceipt) {
      let schedule = await tx.projectPaymentSchedule.findFirst({ where: { tenantId: tenant.id, projectId: project.id, name: `${name} Schedule` }, select: { id: true } });
      if (!schedule) schedule = await tx.projectPaymentSchedule.create({ data: { tenantId: tenant.id, projectId: project.id, name: `${name} Schedule`, amount: new Prisma.Decimal(25_000), dueDate: new Date("2030-01-01T00:00:00Z") }, select: { id: true } });
      scheduleId = schedule.id;
    }
    let paymentId = "";
    let reversalPaymentId = "";
    const largePaymentIds: string[] = [];
    if (withReceipt) {
      const paymentNumber = `${label}-RECEIPT`;
      let payment = await tx.payment.findFirst({ where: { tenantId: tenant.id, paymentNumber }, select: { id: true, projectId: true, status: true, reversedAt: true, amount: true } });
      if (payment && (payment.projectId !== project.id || payment.status !== "SUCCESS" || payment.reversedAt || !payment.amount.equals(5_000))) throw new Error(`Reserved live-test receipt is no longer a valid fixture: ${paymentNumber}`);
      payment ??= await tx.payment.create({ data: { tenantId: tenant.id, projectId: project.id, paymentNumber, paymentType: "ADVANCE", amount: new Prisma.Decimal(5_000), paymentMethod: "OTHER", referenceNumber: `${marker}${label}` }, select: { id: true, projectId: true, status: true, reversedAt: true, amount: true } });
      paymentId = payment.id;
      for (const index of [1, 2]) {
        const largeNumber = `${label}-LARGE-RECEIPT-${index}`;
        let large = await tx.payment.findFirst({ where: { tenantId: tenant.id, paymentNumber: largeNumber }, select: { id: true, projectId: true, status: true, reversedAt: true, amount: true } });
        if (large && (large.projectId !== project.id || large.status !== "SUCCESS" || large.reversedAt || !large.amount.equals(15_000))) throw new Error(`Reserved live-test receipt is no longer a valid fixture: ${largeNumber}`);
        large ??= await tx.payment.create({ data: { tenantId: tenant.id, projectId: project.id, paymentNumber: largeNumber, paymentType: "PARTIAL", amount: new Prisma.Decimal(15_000), paymentMethod: "OTHER", referenceNumber: `${marker}${label}${index}` }, select: { id: true, projectId: true, status: true, reversedAt: true, amount: true } });
        largePaymentIds.push(large.id);
      }
      const reversalNumber = `${label}-REVERSAL-RECEIPT`;
      let reversalPayment = await tx.payment.findFirst({ where: { tenantId: tenant.id, paymentNumber: reversalNumber }, select: { id: true, projectId: true, status: true, reversedAt: true, amount: true } });
      if (reversalPayment && (reversalPayment.projectId !== project.id || !reversalPayment.amount.equals(2_500) || !["SUCCESS", "REFUNDED"].includes(reversalPayment.status))) throw new Error(`Reserved live-test reversal receipt is no longer a valid fixture: ${reversalNumber}`);
      reversalPayment ??= await tx.payment.create({ data: { tenantId: tenant.id, projectId: project.id, paymentNumber: reversalNumber, paymentType: "OTHER", amount: new Prisma.Decimal(2_500), paymentMethod: "OTHER", referenceNumber: `${marker}${label} reversal` }, select: { id: true, projectId: true, status: true, reversedAt: true, amount: true } });
      reversalPaymentId = reversalPayment.id;
    }
    return { tenantId: tenant.id, projectId: project.id, invoiceId: invoice.id, scheduleId, paymentId, largePaymentIds, reversalPaymentId };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

test.beforeAll(async () => {
  if (process.env.RUN_PHASE4B2_PG !== "1") throw new Error("RUN_PHASE4B2_PG=1 is required; refusing to skip live PostgreSQL tests.");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing; use node --env-file=.env.local.");
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  const triggerCheck = await prisma.$queryRaw<Array<{ count: bigint }>>`SELECT count(DISTINCT t.tgname) AS count FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal AND t.tgname IN ('ProjectPaymentAllocation_guard_insert_update','ProjectPaymentAllocation_guard_delete','Phase4B2_Payment_financial_guard','Phase4B2_Invoice_financial_guard','Phase4B2_Schedule_financial_guard','Phase4B2_Milestone_financial_guard')`;
  if (Number(triggerCheck[0]?.count) !== 6) throw new Error("Phase 4B.2 prerequisites missing: expected all six allocation and parent financial guard triggers. Apply the reviewed migration before running live tests.");
  const rlsCheck = await prisma.$queryRaw<Array<{ count: bigint }>>`SELECT count(*) AS count FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('Payment','Invoice','Project','ProjectPaymentSchedule','ProjectPaymentAllocation') AND c.relrowsecurity AND c.relforcerowsecurity`;
  if (Number(rlsCheck[0]?.count) !== 5) throw new Error("Live-test prerequisites missing: RLS and FORCE RLS must be enabled for all financial tables.");
  a = await seedTenant(fixtureSlugs[0], "A", true);
  b = await seedTenant(fixtureSlugs[1], "B", false);
});

test.afterEach(async () => {
  if (a?.paymentId) await prisma.projectPaymentAllocation.deleteMany({ where: { tenantId: a.tenantId, paymentId: { in: [a.paymentId, ...a.largePaymentIds] } } });
});

test.afterAll(async () => {
  try {
    if (a?.paymentId) await prisma.projectPaymentAllocation.deleteMany({ where: { tenantId: a.tenantId, paymentId: { in: [a.paymentId, ...a.largePaymentIds] } } });
  } finally {
    await prisma.$disconnect();
  }
});

test("creates isolated project, invoice, schedule, receipt, and cross-tenant fixtures", async () => {
  expect(a.projectId).toBeTruthy(); expect(a.invoiceId).toBeTruthy(); expect(a.scheduleId).toBeTruthy(); expect(a.paymentId).toBeTruthy();
  expect(b.tenantId).not.toBe(a.tenantId); expect(b.projectId).toBeTruthy(); expect(b.invoiceId).toBeTruthy();
});

test("allocates a successful project receipt to an invoice", async () => {
  const row = await prisma.projectPaymentAllocation.create({ data: { tenantId: a.tenantId, paymentId: a.paymentId, invoiceId: a.invoiceId, amount: new Prisma.Decimal(5_000) } });
  expect(row.amount.toFixed(2)).toBe("5000.00");
});

test("allocates the same cash independently to its schedule without doubling received cash", async () => {
  await prisma.projectPaymentAllocation.create({ data: { tenantId: a.tenantId, paymentId: a.paymentId, invoiceId: a.invoiceId, scheduleId: a.scheduleId, amount: new Prisma.Decimal(5_000) } });
  const [receipt, invoiceAllocation, scheduleAllocation] = await Promise.all([
    prisma.payment.findUniqueOrThrow({ where: { id: a.paymentId }, select: { amount: true } }),
    prisma.projectPaymentAllocation.aggregate({ where: { paymentId: a.paymentId, invoiceId: { not: null } }, _sum: { amount: true } }),
    prisma.projectPaymentAllocation.aggregate({ where: { paymentId: a.paymentId, scheduleId: { not: null } }, _sum: { amount: true } }),
  ]);
  expect(receipt.amount.toFixed(2)).toBe("5000.00");
  expect(invoiceAllocation._sum.amount?.toFixed(2)).toBe("5000.00");
  expect(scheduleAllocation._sum.amount?.toFixed(2)).toBe("5000.00");
});

test("rejects concurrent invoice allocations that exceed the same receipt capacity", async () => {
  const results = await Promise.allSettled([0, 1].map(() => prisma.projectPaymentAllocation.create({ data: { tenantId: a.tenantId, paymentId: a.paymentId, invoiceId: a.invoiceId, amount: new Prisma.Decimal(3_000) } })));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const rejection = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  expect(String(rejection?.reason)).toContain("Receipt invoice allocations exceed receipt amount");
  const [allocated, receipt] = await Promise.all([
    prisma.projectPaymentAllocation.aggregate({ where: { paymentId: a.paymentId, invoiceId: a.invoiceId }, _sum: { amount: true } }),
    prisma.payment.findUniqueOrThrow({ where: { id: a.paymentId }, select: { amount: true, status: true, reversedAt: true } }),
  ]);
  expect(allocated._sum.amount?.toFixed(2)).toBe("3000.00");
  expect(receipt).toEqual({ amount: new Prisma.Decimal(5_000), status: "SUCCESS", reversedAt: null });
});

test("rejects concurrent over-allocation to the same invoice", async () => {
  await prisma.projectPaymentAllocation.deleteMany({ where: { paymentId: a.paymentId } });
  const receipts = a.largePaymentIds;
  const results = await Promise.allSettled(receipts.map((paymentId) => prisma.projectPaymentAllocation.create({ data: { tenantId: a.tenantId, paymentId, invoiceId: a.invoiceId, amount: new Prisma.Decimal(15_000) } })));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await prisma.projectPaymentAllocation.deleteMany({ where: { paymentId: { in: receipts } } });
});

test("rejects concurrent over-allocation to the same schedule", async () => {
  await prisma.projectPaymentAllocation.deleteMany({ where: { paymentId: a.paymentId } });
  const results = await Promise.all([0, 1].map((n) => prisma.projectPaymentAllocation.create({ data: { tenantId: a.tenantId, paymentId: a.paymentId, scheduleId: a.scheduleId, amount: new Prisma.Decimal(3_000 + n) } }).then(() => true, () => false)));
  expect(results.filter(Boolean)).toHaveLength(1);
});

test("rejects concurrent schedule allocations that exceed the same receipt capacity", async () => {
  const results = await Promise.allSettled([0, 1].map(() => prisma.projectPaymentAllocation.create({ data: { tenantId: a.tenantId, paymentId: a.paymentId, scheduleId: a.scheduleId, amount: new Prisma.Decimal(3_000) } })));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const rejection = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  expect(String(rejection?.reason)).toContain("Receipt schedule allocations exceed receipt amount");
  const [allocated, receipt] = await Promise.all([
    prisma.projectPaymentAllocation.aggregate({ where: { paymentId: a.paymentId, scheduleId: a.scheduleId }, _sum: { amount: true } }),
    prisma.payment.findUniqueOrThrow({ where: { id: a.paymentId }, select: { amount: true, status: true, reversedAt: true } }),
  ]);
  expect(allocated._sum.amount?.toFixed(2)).toBe("3000.00");
  expect(receipt).toEqual({ amount: new Prisma.Decimal(5_000), status: "SUCCESS", reversedAt: null });
});

test("rejects cross-tenant invoice allocation", async () => {
  await expect(prisma.projectPaymentAllocation.create({ data: { tenantId: a.tenantId, paymentId: a.paymentId, invoiceId: b.invoiceId, amount: new Prisma.Decimal(100) } })).rejects.toThrow();
});

test("protects allocations on closed projects and blocks successful receipt deletion", async () => {
  await expect(prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: a.projectId }, data: { status: "CLOSED" } });
    await tx.projectPaymentAllocation.create({ data: { tenantId: a.tenantId, paymentId: a.paymentId, scheduleId: a.scheduleId, amount: new Prisma.Decimal(100) } });
  })).rejects.toThrow();
  await expect(prisma.payment.delete({ where: { id: a.paymentId } })).rejects.toThrow();
  const receipt = await prisma.payment.findUniqueOrThrow({ where: { id: a.paymentId }, select: { status: true, reversedAt: true } });
  expect(receipt).toEqual({ status: "SUCCESS", reversedAt: null });
});

test("audits reversal, preserves rollback, and prevents reversal metadata changes", async () => {
  const initial = await prisma.payment.findUniqueOrThrow({ where: { id: a.reversalPaymentId }, select: { status: true, reversedAt: true, reversalReason: true } });
  if (initial.status === "SUCCESS") {
    const rollbackMarker = new Error("intentional rollback of reversal test");
    await expect(prisma.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: a.reversalPaymentId }, data: { status: "REFUNDED", reversedAt: new Date(), reversalReason: "test rollback only" } });
      throw rollbackMarker;
    })).rejects.toThrow("intentional rollback of reversal test");
    const afterRollback = await prisma.payment.findUniqueOrThrow({ where: { id: a.reversalPaymentId }, select: { status: true, reversedAt: true, reversalReason: true } });
    expect(afterRollback).toEqual({ status: "SUCCESS", reversedAt: null, reversalReason: null });
    await prisma.payment.update({ where: { id: a.reversalPaymentId }, data: { status: "REFUNDED", reversedAt: new Date(), reversalReason: "Phase 4B.2 live integration reversal test" } });
  }
  const reversed = await prisma.payment.findUniqueOrThrow({ where: { id: a.reversalPaymentId }, select: { status: true, reversedAt: true, reversalReason: true } });
  expect(reversed.status).toBe("REFUNDED");
  expect(reversed.reversedAt).toBeInstanceOf(Date);
  expect(reversed.reversalReason).toBe("Phase 4B.2 live integration reversal test");
  await expect(prisma.payment.update({ where: { id: a.reversalPaymentId }, data: { status: "SUCCESS", reversedAt: null, reversalReason: null } })).rejects.toThrow();
  const afterRejectedChange = await prisma.payment.findUniqueOrThrow({ where: { id: a.reversalPaymentId }, select: { status: true, reversedAt: true, reversalReason: true } });
  expect(afterRejectedChange).toEqual(reversed);
});
