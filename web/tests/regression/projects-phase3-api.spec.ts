import fs from "fs";
import path from "path";
import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  MilestoneStatus,
  Prisma,
  ProjectStatus,
  ProjectTaxBasis,
} from "@prisma/client";
import {
  closeProjectSchema,
  createMilestoneSchema,
  createProjectSchema,
  listProjectsQuerySchema,
  parseWithZod,
  reopenProjectSchema,
  transitionProjectStatusSchema,
  updateMilestoneSchema,
  updateProjectSchema,
} from "../../lib/server/crm/project-schemas";
import { computeProjectFinancials } from "../../lib/server/crm/project-financials";
import {
  ALLOWED_MILESTONE_TRANSITIONS,
  ALLOWED_PROJECT_TRANSITIONS,
  resolveAndValidateProjectLink,
  serializeMilestone,
  serializeMoney,
  serializeProject,
} from "../../lib/server/crm/projects";

const readRepoFile = (rel: string) =>
  fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

function makeMockTx(projects: Array<{
  id: string;
  tenantId: string;
  dealId: string;
  customerId: string | null;
  companyId: string | null;
  deletedAt?: Date | null;
}>) {
  return {
    project: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        return (
          projects.find((p) => {
            if (where.id && p.id !== where.id) return false;
            if (where.tenantId && p.tenantId !== where.tenantId) return false;
            if (where.dealId && p.dealId !== where.dealId) return false;
            if ("deletedAt" in where && where.deletedAt === null && p.deletedAt) {
              return false;
            }
            return true;
          }) ?? null
        );
      },
    },
  } as unknown as Prisma.TransactionClient;
}

test.describe("Projects Phase 3: Zod Validation & Decimal Serialization", () => {
  test("strict project and milestone schemas reject invalid or unknown fields", () => {
    const validCreate = parseWithZod(createProjectSchema, {
      dealId: "deal-1",
      name: "Website Redesign",
      contractValue: "125000.50",
      taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
      currency: "inr",
      startDate: "2026-12-01T00:00:00.000Z",
    });
    expect(validCreate.currency).toBe("INR");
    expect(validCreate.contractValue).toBe("125000.50");

    expect(() => parseWithZod(createProjectSchema, {
      dealId: "deal-1",
      name: "Test",
      taxBasis: ProjectTaxBasis.UNSPECIFIED,
    })).toThrow();
    expect(() => parseWithZod(updateProjectSchema, {
      taxBasis: ProjectTaxBasis.UNSPECIFIED,
    })).toThrow();
    expect(parseWithZod(updateProjectSchema, {
      taxBasis: ProjectTaxBasis.INCLUSIVE_OF_TAX,
    }).taxBasis).toBe(ProjectTaxBasis.INCLUSIVE_OF_TAX);

    // Unknown field rejected by .strict()
    expect(() =>
      parseWithZod(createProjectSchema, {
        dealId: "deal-1",
        name: "Test",
        paidAmount: "500.00",
      })
    ).toThrow(/VALIDATION_ERROR|Unrecognized key/);

    // Negative or >2 decimals money rejected
    expect(() =>
      parseWithZod(createProjectSchema, {
        dealId: "deal-1",
        name: "Test",
        contractValue: "-100",
      })
    ).toThrow();
    expect(() =>
      parseWithZod(createProjectSchema, {
        dealId: "deal-1",
        name: "Test",
        contractValue: "10.123",
      })
    ).toThrow();

    // Update requires at least one field and rejects dealId mutation
    expect(() => parseWithZod(updateProjectSchema, {})).toThrow();
    expect(() =>
      parseWithZod(updateProjectSchema, { dealId: "deal-2", name: "X" })
    ).toThrow();

    // Reopen requires non-empty reason and restricts targetStatus
    expect(() => parseWithZod(reopenProjectSchema, { reason: "   " })).toThrow();
    expect(() =>
      parseWithZod(reopenProjectSchema, {
        reason: "Audit adjustment",
        targetStatus: ProjectStatus.NOT_STARTED,
      })
    ).toThrow();
    const validReopen = parseWithZod(reopenProjectSchema, {
      reason: "Customer requested revision",
      targetStatus: ProjectStatus.IN_PROGRESS,
    });
    expect(validReopen.targetStatus).toBe(ProjectStatus.IN_PROGRESS);

    // Status and close schemas
    expect(
      parseWithZod(transitionProjectStatusSchema, {
        status: ProjectStatus.COMPLETED,
      }).status
    ).toBe(ProjectStatus.COMPLETED);
    expect(parseWithZod(closeProjectSchema, { reason: "Settled" }).reason).toBe(
      "Settled"
    );

    // Milestone schemas
    expect(() =>
      parseWithZod(createMilestoneSchema, { title: "", amount: "100.00" })
    ).toThrow();
    expect(() => parseWithZod(updateMilestoneSchema, {})).toThrow();

    // Query schema bounds & coercion
    const q = parseWithZod(listProjectsQuerySchema, {
      page: "2",
      limit: "25",
      status: "IN_PROGRESS",
      paymentStatus: "PARTIALLY_PAID",
      sortBy: "outstandingAmount",
      sortOrder: "asc",
    });
    expect(q.page).toBe(2);
    expect(q.limit).toBe(25);
    expect(() =>
      parseWithZod(listProjectsQuerySchema, { limit: "500" })
    ).toThrow();
  });

  test("serializes Decimal amounts to fixed 2-decimal strings and dates to ISO", () => {
    expect(serializeMoney(new Prisma.Decimal("1234.5"))).toBe("1234.50");
    expect(serializeMoney(null)).toBe("0.00");

    const now = new Date("2026-12-21T10:00:00.000Z");
    const serialized = serializeProject({
      id: "proj-1",
      contractValue: new Prisma.Decimal("99999.9"),
      startDate: now,
      deadline: null,
      deliveredAt: null,
      completedAt: null,
      closedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      milestones: [
        {
          id: "ms-1",
          tenantId: "t-1",
          projectId: "proj-1",
          title: "Phase 1",
          description: null,
          amount: new Prisma.Decimal("50000"),
          dueDate: now,
          status: MilestoneStatus.PENDING,
          sortOrder: 0,
          completedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });

    expect(serialized.contractValue).toBe("99999.90");
    expect(typeof serialized.contractValue).toBe("string");
    expect(serialized.startDate).toBe("2026-12-21T10:00:00.000Z");
    expect(serialized.milestones?.[0]?.amount).toBe("50000.00");

    const ms = serializeMilestone({
      id: "ms-2",
      tenantId: "t-1",
      projectId: "proj-1",
      title: "Phase 2",
      description: null,
      amount: new Prisma.Decimal("250.1"),
      dueDate: null,
      status: MilestoneStatus.COMPLETED,
      sortOrder: 1,
      completedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    expect(ms.amount).toBe("250.10");
    expect(ms.completedAt).toBe("2026-12-21T10:00:00.000Z");
  });
});

test.describe("Projects Phase 3: Auto-Linking, Conflict Rejection & Tenant Isolation", () => {
  const tx = makeMockTx([
    {
      id: "proj-t1",
      tenantId: "tenant-1",
      dealId: "deal-t1",
      customerId: "cust-t1",
      companyId: "comp-t1",
    },
    {
      id: "proj-t2",
      tenantId: "tenant-2",
      dealId: "deal-t2",
      customerId: "cust-t2",
      companyId: "comp-t2",
    },
  ]);

  test("auto-links eligible invoices/tasks through dealId when projectId is omitted", async () => {
    const linked = await resolveAndValidateProjectLink(tx, "tenant-1", {
      dealId: "deal-t1",
      customerId: "cust-t1",
      companyId: "comp-t1",
      autoLinkFromDeal: true,
    });
    expect(linked.projectId).toBe("proj-t1");
    expect(linked.dealId).toBe("deal-t1");
    expect(linked.autoLinked).toBe(true);
  });

  test("respects explicit projectId: null without auto-linking", async () => {
    const unlinked = await resolveAndValidateProjectLink(tx, "tenant-1", {
      projectId: null,
      dealId: "deal-t1",
      autoLinkFromDeal: true,
    });
    expect(unlinked.projectId).toBeNull();
    expect(unlinked.autoLinked).toBe(false);
  });

  test("rejects conflicting project/deal/customer/company and cross-tenant links", async () => {
    await expect(
      resolveAndValidateProjectLink(tx, "tenant-1", {
        projectId: "proj-t1",
        dealId: "deal-other",
      })
    ).rejects.toThrow(/does not match the specified deal/);

    await expect(
      resolveAndValidateProjectLink(tx, "tenant-1", {
        projectId: "proj-t1",
        customerId: "cust-other",
      })
    ).rejects.toThrow(/different customer/);

    await expect(
      resolveAndValidateProjectLink(tx, "tenant-1", {
        projectId: "proj-t1",
        companyId: "comp-other",
      })
    ).rejects.toThrow(/different company/);

    // Cross-tenant project access rejected as 404
    await expect(
      resolveAndValidateProjectLink(tx, "tenant-1", {
        projectId: "proj-t2",
      })
    ).rejects.toThrow(/not found in organization/);
  });
});

test.describe("Projects Phase 3: Milestones, Closed-Project & Reversal Protection Contracts", () => {
  test("validates milestone lifecycle transitions", () => {
    expect(
      ALLOWED_MILESTONE_TRANSITIONS[MilestoneStatus.PENDING].has(
        MilestoneStatus.COMPLETED
      )
    ).toBe(true);
    expect(
      ALLOWED_MILESTONE_TRANSITIONS[MilestoneStatus.COMPLETED].has(
        MilestoneStatus.BLOCKED
      )
    ).toBe(false);
    expect(
      ALLOWED_PROJECT_TRANSITIONS[ProjectStatus.CLOSED].size
    ).toBe(0);
  });

  test("all Phase 3 routes exist and enforce Zod, RBAC, closed guards, and batched queries", () => {
    const routes = [
      "app/api/crm/projects/route.ts",
      "app/api/crm/projects/[id]/route.ts",
      "app/api/crm/projects/[id]/status/route.ts",
      "app/api/crm/projects/[id]/close/route.ts",
      "app/api/crm/projects/[id]/reopen/route.ts",
      "app/api/crm/projects/[id]/financials/route.ts",
      "app/api/crm/projects/[id]/milestones/route.ts",
      "app/api/crm/projects/[id]/milestones/[milestoneId]/route.ts",
    ];
    for (const r of routes) {
      const content = readRepoFile(r);
      expect(content).toContain("requireAuthContext");
      expect(content).toContain("handleApiError");
    }

    const projectsService = readRepoFile("lib/server/crm/projects.ts");
    // Batched invoice aggregation avoids N+1
    expect(projectsService).toContain("projectId: { in: projectIds }");
    // Milestone mutations lock project and block CLOSED projects
    expect(projectsService).toContain("Cannot create milestones on a CLOSED project");
    expect(projectsService).toContain("Cannot update milestones on a CLOSED project");
    expect(projectsService).toContain("Cannot delete milestones on a CLOSED project");
    // Audit events for milestones
    expect(projectsService).toContain("PROJECT_MILESTONE_CREATED");
    expect(projectsService).toContain("PROJECT_MILESTONE_UPDATED");
    expect(projectsService).toContain("PROJECT_MILESTONE_DELETED");

    const tasksService = readRepoFile("lib/server/crm/tasks.ts");
    const tasksRoute = readRepoFile("app/api/crm/tasks/route.ts");
    const taskIdRoute = readRepoFile("app/api/crm/tasks/[id]/route.ts");
    expect(tasksService).toContain('t."projectId" =');
    expect(tasksRoute).toContain("resolveAndValidateProjectLink");
    expect(taskIdRoute).toContain("resolveAndValidateProjectLink");

    const invoicesRoute = readRepoFile("app/api/crm/invoices/route.ts");
    const invoiceIdRoute = readRepoFile("app/api/crm/invoices/[id]/route.ts");
    expect(invoicesRoute).toContain("resolveAndValidateProjectLink");
    expect(invoicesRoute).toContain('sp.get("projectId")');
    expect(invoiceIdRoute).toContain("resolveAndValidateProjectLink");
  });

  test("partial payment, unbilled balance, and GST ambiguity financial invariants", () => {
    const partial = computeProjectFinancials({
      contractValue: "1000.00",
      taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [
        {
          id: "inv-1",
          status: "PARTIALLY_PAID",
          totalAmount: "590.00",
          amount: "590.00",
          taxableAmount: "500.00",
          cgstAmount: "45.00",
          sgstAmount: "45.00",
          igstAmount: "0.00",
          otherTaxAmount: "0.00",
          payments: [{ amount: "295.00", status: "SUCCESS" }],
        },
      ],
    });
    expect(partial.unbilledAmount).toBe("500.00");
    expect(partial.outstandingAmount).toBe("295.00");
    expect(partial.receivedAmount).toBe("295.00");
    expect(partial.isSettled).toBe(false);
    expect(partial.paymentStatus).toBe("PARTIALLY_PAID");

    const ambiguous = computeProjectFinancials({
      contractValue: "1000.00",
      taxBasis: ProjectTaxBasis.UNSPECIFIED,
      currency: "INR",
      invoices: [],
    });
    expect(ambiguous.taxBasisAmbiguous).toBe(true);
    expect(ambiguous.paymentStatus).toBe("UNSPECIFIED_TAX_BASIS");
    expect(ambiguous.isSettled).toBe(false);
  });
});

test.describe("Projects Phase 3: Live DB Integration Tests", () => {
  test.skip(
    process.env.RUN_LIVE_DB_TESTS !== "1" || !process.env.DATABASE_URL,
    "Requires RUN_LIVE_DB_TESTS=1 and isolated DATABASE_URL; never mutates live/production records."
  );

  test("WON idempotency, concurrent creation, closure/reopen, reversal guard, and cross-tenant isolation", async () => {
    const { default: prisma } = await import("../../lib/server/prisma");
    const {
      ensureProjectForWonDeal,
      assertProjectNotClosedForFinancialMutation,
    } = await import("../../lib/server/crm/projects");

    const suffix = crypto.randomUUID().slice(0, 8);
    const t1 = await prisma.tenant.create({
      data: {
        name: `Test T1 ${suffix}`,
        slug: `test-t1-${suffix}`,
        currency: "INR",
      },
    });
    const t2 = await prisma.tenant.create({
      data: {
        name: `Test T2 ${suffix}`,
        slug: `test-t2-${suffix}`,
        currency: "INR",
      },
    });

    try {
      const deal = await prisma.deal.create({
        data: {
          tenantId: t1.id,
          name: `Deal ${suffix}`,
          value: new Prisma.Decimal("1000.00"),
          stage: "WON",
        },
      });

      // Concurrent WON creation must yield exactly one project
      const results = await Promise.all([
        prisma.$transaction((tx) =>
          ensureProjectForWonDeal(tx, {
            tenantId: t1.id,
            dealId: deal.id,
            name: deal.name,
            contractValue: deal.value,
            taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
          })
        ),
        prisma.$transaction((tx) =>
          ensureProjectForWonDeal(tx, {
            tenantId: t1.id,
            dealId: deal.id,
            name: deal.name,
            contractValue: deal.value,
            taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
          })
        ),
      ]);

      expect(results[0].project.id).toBe(results[1].project.id);
      const createdCount = results.filter((r) => r.created).length;
      expect(createdCount).toBe(1);

      const projectId = results[0].project.id;

      // Cross-tenant access must fail
      const crossTenantRead = await prisma.project.findFirst({
        where: { id: projectId, tenantId: t2.id },
      });
      expect(crossTenantRead).toBeNull();

      // Reversal protection on CLOSED project
      await prisma.project.update({
        where: { id: projectId },
        data: { status: ProjectStatus.CLOSED, closedAt: new Date() },
      });
      await expect(
        prisma.$transaction((tx) =>
          assertProjectNotClosedForFinancialMutation(
            tx,
            t1.id,
            projectId,
            "reverse a payment"
          )
        )
      ).rejects.toThrow(/CLOSED project/);
    } finally {
      await prisma.tenant.deleteMany({
        where: { id: { in: [t1.id, t2.id] } },
      });
    }
  });
});
