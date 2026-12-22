import fs from "fs";
import path from "path";
import { expect, test } from "@playwright/test";
import { Prisma, ProjectStatus, ProjectTaxBasis } from "@prisma/client";
import {
  assertCanAccessProjectRecord,
  assertPermission,
  hasPermission,
  INVOICE_ACTIONS,
  INVOICE_MODULE,
  PAYMENT_ACTIONS,
  PAYMENT_MODULE,
  PROJECT_ACTIONS,
  PROJECT_MODULE,
} from "../../lib/server/auth/permissions";
import { computeProjectFinancials } from "../../lib/server/crm/project-financials";
import { ALLOWED_PROJECT_TRANSITIONS } from "../../lib/server/crm/projects";

const readRepoFile = (rel: string) =>
  fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

function makeCtx(params: {
  roleName: string;
  userId?: string;
  isOrgOwner?: boolean;
  isSuperAdmin?: boolean;
  dataScope?: string | null;
  permissions?: Array<{
    module: string;
    action: string | null;
    scope: string;
    hasAccess: boolean;
  }>;
}) {
  return {
    user: {
      id: params.userId ?? "user-1",
      name: "Test User",
      email: "test@example.com",
      phone: null,
      avatar: null,
      status: "ACTIVE",
      mustResetPassword: false,
      isSuperAdmin: params.isSuperAdmin ?? false,
    },
    tenantUser: {
      id: "tu-1",
      tenantId: "tenant-1",
      userId: params.userId ?? "user-1",
      roleId: "role-1",
      departmentId: null,
      designation: null,
      dataScope: params.dataScope ?? null,
      isOrgOwner: params.isOrgOwner ?? false,
      status: "ACTIVE",
      tenant: {
        id: "tenant-1",
        name: "Test Tenant",
        slug: "test-tenant",
        plan: "pro",
        status: "ACTIVE",
        logo: null,
        brandPrimaryColor: null,
        currency: "INR",
        timezone: "UTC",
        taxId: null,
        address: null,
      },
    },
    role: {
      id: "role-1",
      name: params.roleName,
      permissions: params.permissions ?? [],
    },
  };
}

test.describe("Projects Phase 2: Financial Aggregation & GST Basis", () => {
  test("UNSPECIFIED tax basis is flagged ambiguous and never marked settled", () => {
    const result = computeProjectFinancials({
      contractValue: "100000.00",
      taxBasis: ProjectTaxBasis.UNSPECIFIED,
      currency: "INR",
      invoices: [
        {
          id: "inv-1",
          status: "PAID",
          totalAmount: "100000.00",
          amount: "100000.00",
          taxableAmount: "100000.00",
          cgstAmount: "0",
          sgstAmount: "0",
          igstAmount: "0",
          otherTaxAmount: "0",
          payments: [{ amount: "100000.00", status: "SUCCESS" }],
        },
      ],
    });

    expect(result.taxBasisAmbiguous).toBe(true);
    expect(result.isSettled).toBe(false);
    expect(result.paymentStatus).toBe("UNSPECIFIED_TAX_BASIS");
    expect(result.unbilledAmount).toBeNull();
    expect(result.remainingContractAmount).toBeNull();
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  test("EXCLUSIVE_OF_TAX: paying only pre-tax amount leaves GST outstanding and NOT settled", () => {
    const partial = computeProjectFinancials({
      contractValue: "100000.00",
      taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [
        {
          id: "inv-1",
          status: "PARTIALLY_PAID",
          totalAmount: "118000.00",
          amount: "118000.00",
          taxableAmount: "100000.00",
          cgstAmount: "9000.00",
          sgstAmount: "9000.00",
          igstAmount: "0",
          otherTaxAmount: "0",
          payments: [{ amount: "100000.00", status: "SUCCESS" }],
        },
      ],
    });

    expect(partial.invoicedTaxableAmount).toBe("100000.00");
    expect(partial.invoicedTaxAmount).toBe("18000.00");
    expect(partial.invoicedTotalAmount).toBe("118000.00");
    expect(partial.unbilledAmount).toBe("0.00");
    expect(partial.outstandingAmount).toBe("18000.00");
    expect(partial.isSettled).toBe(false);
    expect(partial.paymentStatus).toBe("PARTIALLY_PAID");

    const settled = computeProjectFinancials({
      contractValue: "100000.00",
      taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [
        {
          id: "inv-1",
          status: "PAID",
          totalAmount: "118000.00",
          amount: "118000.00",
          taxableAmount: "100000.00",
          cgstAmount: "9000.00",
          sgstAmount: "9000.00",
          igstAmount: "0",
          otherTaxAmount: "0",
          payments: [
            { amount: "59000.00", status: "SUCCESS" },
            { amount: "59000.00", status: "SUCCESS" },
          ],
        },
      ],
    });

    expect(settled.unbilledAmount).toBe("0.00");
    expect(settled.outstandingAmount).toBe("0.00");
    expect(settled.remainingContractAmount).toBe("0.00");
    expect(settled.receivedAmount).toBe("118000.00");
    expect(settled.isSettled).toBe(true);
    expect(settled.paymentStatus).toBe("PAID");
  });

  test("INCLUSIVE_OF_TAX handles partial billing, unbilled balance, and Decimal precision", () => {
    const result = computeProjectFinancials({
      contractValue: "100.00",
      taxBasis: ProjectTaxBasis.INCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [
        {
          id: "inv-1",
          status: "PARTIALLY_PAID",
          totalAmount: "60.30",
          amount: "60.30",
          taxableAmount: "51.10",
          cgstAmount: "4.60",
          sgstAmount: "4.60",
          igstAmount: "0",
          otherTaxAmount: "0",
          payments: [
            { amount: "0.10", status: "SUCCESS" },
            { amount: "0.20", status: "SUCCESS" },
            { amount: "10.00", status: "FAILED" },
            { amount: "5.00", status: "PENDING" },
          ],
        },
        {
          id: "inv-draft",
          status: "DRAFT",
          totalAmount: "20.00",
          amount: "20.00",
          taxableAmount: "20.00",
          cgstAmount: "0",
          sgstAmount: "0",
          igstAmount: "0",
          otherTaxAmount: "0",
          payments: [],
        },
        {
          id: "inv-cancelled",
          status: "CANCELLED",
          totalAmount: "50.00",
          amount: "50.00",
          taxableAmount: "50.00",
          cgstAmount: "0",
          sgstAmount: "0",
          igstAmount: "0",
          otherTaxAmount: "0",
          payments: [{ amount: "5.00", status: "SUCCESS" }],
        },
      ],
    });

    expect(result.receivedAmount).toBe("0.30");
    expect(result.invoicedTotalAmount).toBe("60.30");
    expect(result.unbilledAmount).toBe("39.70");
    expect(result.outstandingAmount).toBe("60.00");
    expect(result.remainingContractAmount).toBe("99.70");
    expect(result.draftInvoicedAmount).toBe("20.00");
    expect(result.draftInvoiceCount).toBe(1);
    expect(result.excludedPaymentsAmount).toBe("5.00");
    expect(result.warnings.length).toBe(1);
    expect(result.isSettled).toBe(false);
    expect(result.paymentStatus).toBe("PARTIALLY_PAID");
  });

  test("Decimal arithmetic matches Prisma.Decimal without float drift", () => {
    const result = computeProjectFinancials({
      contractValue: new Prisma.Decimal("0.30"),
      taxBasis: ProjectTaxBasis.INCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [
        {
          id: "inv-1",
          status: "PAID",
          totalAmount: "0.30",
          amount: "0.30",
          taxableAmount: "0.30",
          cgstAmount: "0",
          sgstAmount: "0",
          igstAmount: "0",
          otherTaxAmount: "0",
          payments: [
            { amount: "0.10", status: "SUCCESS" },
            { amount: "0.20", status: "SUCCESS" },
          ],
        },
      ],
    });

    expect(result.receivedAmount).toBe("0.30");
    expect(result.outstandingAmount).toBe("0.00");
    expect(result.isSettled).toBe(true);
    expect(result.paymentStatus).toBe("PAID");
  });
});

test.describe("Projects Phase 2: Lifecycle Transitions", () => {
  test("enforces valid 7-state lifecycle transitions and blocks direct exits from CLOSED", () => {
    expect(ALLOWED_PROJECT_TRANSITIONS[ProjectStatus.NOT_STARTED].has(ProjectStatus.IN_PROGRESS)).toBe(true);
    expect(ALLOWED_PROJECT_TRANSITIONS[ProjectStatus.NOT_STARTED].has(ProjectStatus.CLOSED)).toBe(false);
    expect(ALLOWED_PROJECT_TRANSITIONS[ProjectStatus.IN_PROGRESS].has(ProjectStatus.COMPLETED)).toBe(true);
    expect(ALLOWED_PROJECT_TRANSITIONS[ProjectStatus.CLIENT_REVIEW].has(ProjectStatus.COMPLETED)).toBe(true);
    expect(ALLOWED_PROJECT_TRANSITIONS[ProjectStatus.COMPLETED].has(ProjectStatus.CLOSED)).toBe(true);
    expect(ALLOWED_PROJECT_TRANSITIONS[ProjectStatus.CLOSED].size).toBe(0);
    expect(ALLOWED_PROJECT_TRANSITIONS[ProjectStatus.CANCELLED].has(ProjectStatus.NOT_STARTED)).toBe(true);
  });
});

test.describe("Projects Phase 2: RBAC Permissions & Data Scope", () => {
  test("enforces role defaults and explicit RolePermission overrides", () => {
    const owner = makeCtx({ roleName: "SALES", isOrgOwner: true });
    expect(hasPermission(owner, PROJECT_MODULE, PROJECT_ACTIONS.CLOSE)).toBe(true);
    expect(hasPermission(owner, PAYMENT_MODULE, PAYMENT_ACTIONS.DELETE)).toBe(true);

    const manager = makeCtx({ roleName: "MANAGER" });
    expect(hasPermission(manager, PROJECT_MODULE, PROJECT_ACTIONS.UPDATE)).toBe(true);
    expect(hasPermission(manager, PROJECT_MODULE, PROJECT_ACTIONS.CLOSE)).toBe(false);
    expect(hasPermission(manager, PROJECT_MODULE, PROJECT_ACTIONS.REOPEN)).toBe(false);
    expect(hasPermission(manager, PAYMENT_MODULE, PAYMENT_ACTIONS.CREATE)).toBe(true);
    expect(hasPermission(manager, PAYMENT_MODULE, PAYMENT_ACTIONS.DELETE)).toBe(false);
    expect(hasPermission(manager, INVOICE_MODULE, INVOICE_ACTIONS.DELETE)).toBe(false);

    const sales = makeCtx({ roleName: "SALES" });
    expect(hasPermission(sales, PROJECT_MODULE, PROJECT_ACTIONS.READ)).toBe(true);
    expect(hasPermission(sales, PAYMENT_MODULE, PAYMENT_ACTIONS.CREATE)).toBe(false);
    expect(hasPermission(sales, PAYMENT_MODULE, PAYMENT_ACTIONS.DELETE)).toBe(false);
    expect(() =>
      assertPermission(sales, PAYMENT_MODULE, PAYMENT_ACTIONS.CREATE)
    ).toThrow();

    const customDenied = makeCtx({ roleName: "CUSTOM_ROLE" });
    expect(hasPermission(customDenied, PROJECT_MODULE, PROJECT_ACTIONS.READ)).toBe(false);

    const explicitGrant = makeCtx({
      roleName: "MANAGER",
      permissions: [
        {
          module: "projects",
          action: "read,close,reopen",
          scope: "ORGANIZATION",
          hasAccess: true,
        },
        {
          module: "payments",
          action: "delete",
          scope: "ORGANIZATION",
          hasAccess: false,
        },
      ],
    });
    expect(hasPermission(explicitGrant, PROJECT_MODULE, PROJECT_ACTIONS.CLOSE)).toBe(true);
    expect(hasPermission(explicitGrant, PROJECT_MODULE, PROJECT_ACTIONS.REOPEN)).toBe(true);
    expect(hasPermission(explicitGrant, PROJECT_MODULE, PROJECT_ACTIONS.DELETE)).toBe(false);
    expect(hasPermission(explicitGrant, PAYMENT_MODULE, PAYMENT_ACTIONS.DELETE)).toBe(false);
  });

  test("OWN data scope prevents cross-owner project access", () => {
    const salesUser = makeCtx({ roleName: "SALES", userId: "user-a" });
    expect(() =>
      assertCanAccessProjectRecord(salesUser, { ownerId: "user-a" })
    ).not.toThrow();
    expect(() =>
      assertCanAccessProjectRecord(salesUser, { ownerId: "user-b" })
    ).toThrow();

    const managerUser = makeCtx({ roleName: "MANAGER", userId: "user-m" });
    expect(() =>
      assertCanAccessProjectRecord(managerUser, { ownerId: "user-b" })
    ).not.toThrow();
  });
});

test.describe("Projects Phase 2: WON Idempotency, Concurrency & Guard Wiring", () => {
  test("all Deal WON paths call ensureProjectForWonDeal inside transactions", () => {
    const dealsService = readRepoFile("lib/server/crm/deals.ts");
    const dealsPost = readRepoFile("app/api/crm/deals/route.ts");
    const leadPatch = readRepoFile("app/api/crm/leads/[id]/route.ts");
    const projectsService = readRepoFile("lib/server/crm/projects.ts");

    expect(dealsService).toContain("ensureProjectForWonDeal(tx,");
    expect(dealsPost).toContain("ensureProjectForWonDeal(tx,");
    expect(leadPatch).toContain("ensureProjectForWonDeal(tx,");

    // Uses ON CONFLICT ("dealId") DO NOTHING so concurrent WON transitions stay safe
    expect(projectsService).toContain('ON CONFLICT ("dealId") DO NOTHING');
    // Uses FOR UPDATE row locks on project mutations
    expect(projectsService).toContain("FOR UPDATE");
    // Does not delete projects on deal reopen
    expect(dealsService).not.toMatch(/project\.delete/);
    expect(leadPatch).not.toMatch(/project\.delete/);
  });

  test("invoice and payment mutation routes enforce RBAC and closed-project guards", () => {
    const invoicesRoute = readRepoFile("app/api/crm/invoices/route.ts");
    const invoiceIdRoute = readRepoFile("app/api/crm/invoices/[id]/route.ts");
    const invoiceSendRoute = readRepoFile("app/api/crm/invoices/[id]/send/route.ts");
    const paymentCreateRoute = readRepoFile("app/api/crm/payments/invoice/[invoiceId]/route.ts");
    const paymentDeleteRoute = readRepoFile("app/api/crm/payments/[paymentId]/route.ts");
    const invoiceHelpers = readRepoFile("lib/server/finance/invoice-helpers.ts");

    expect(invoicesRoute).toContain("assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.CREATE)");
    expect(invoicesRoute).toContain("assertProjectNotClosedForFinancialMutation");

    expect(invoiceIdRoute).toContain("assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.UPDATE)");
    expect(invoiceIdRoute).toContain("assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.DELETE)");
    expect(invoiceIdRoute).toContain("assertProjectNotClosedForFinancialMutation");

    expect(invoiceSendRoute).toContain("assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.UPDATE)");
    expect(invoiceSendRoute).toContain("assertProjectNotClosedForFinancialMutation");

    expect(paymentCreateRoute).toContain("PAYMENT_ACTIONS.CREATE");
    expect(paymentCreateRoute).toContain("assertProjectNotClosedForFinancialMutation");
    expect(paymentCreateRoute).toContain("FOR UPDATE");
    expect(paymentCreateRoute).toContain("cannot exceed remaining balance");

    expect(paymentDeleteRoute).toContain("PAYMENT_ACTIONS.DELETE");
    expect(paymentDeleteRoute).toContain("assertProjectNotClosedForFinancialMutation");
    expect(paymentDeleteRoute).toContain("FOR UPDATE");

    expect(invoiceHelpers).toContain("relations.projectId");
  });
});
