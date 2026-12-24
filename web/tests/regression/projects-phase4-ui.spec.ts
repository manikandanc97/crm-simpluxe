import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {
  ALLOWED_PROJECT_TRANSITIONS,
  getPaymentProgressPercent,
  PAYMENT_STATUS_META,
  PROJECT_STATUS_META,
} from "../../features/projects/utils/project-display";
import {
  CORE_NAVIGATION_GROUPS,
  isRouteAllowed,
  roleRouteConfig,
} from "../../shared/lib/auth/rbac";
import { CRM_ROLES } from "../../shared/lib/auth/rbac/roles";

test.describe("Projects Phase 4 — UI, RBAC & Integration Contract", () => {
  test("navigation includes Projects under Work Management alongside Tasks and Calendar", () => {
    const workGroup = CORE_NAVIGATION_GROUPS.find(
      (g) => g.label === "Work Management"
    );
    expect(workGroup).toBeTruthy();
    const hrefs = workGroup!.items.map((i) => i.href);
    expect(hrefs).toEqual(["/projects", "/tasks", "/calendar"]);
  });

  test("RBAC route guards allow Projects for authorized roles and block SUPPORT", () => {
    expect(isRouteAllowed("/projects", roleRouteConfig[CRM_ROLES.ADMIN])).toBe(true);
    expect(isRouteAllowed("/projects/abc-123", roleRouteConfig[CRM_ROLES.ADMIN])).toBe(true);
    expect(isRouteAllowed("/projects", roleRouteConfig[CRM_ROLES.MANAGER])).toBe(true);
    expect(isRouteAllowed("/projects", roleRouteConfig[CRM_ROLES.SALES])).toBe(true);
    expect(isRouteAllowed("/projects", roleRouteConfig[CRM_ROLES.EMPLOYEE])).toBe(true);
    expect(isRouteAllowed("/projects", roleRouteConfig[CRM_ROLES.SUPPORT])).toBe(false);
  });

  test("payment progress never reports settled/100% when GST basis is UNSPECIFIED", () => {
    const ambiguous = getPaymentProgressPercent({
      currency: "INR",
      taxBasis: "UNSPECIFIED",
      contractValue: "100000.00",
      invoicedTaxableAmount: "100000.00",
      invoicedTaxAmount: "18000.00",
      invoicedTotalAmount: "118000.00",
      basisInvoicedAmount: null,
      draftInvoicedAmount: "0.00",
      receivedAmount: "118000.00",
      excludedPaymentsAmount: "0.00",
      outstandingAmount: "0.00",
      unbilledAmount: null,
      remainingContractAmount: null,
      paymentStatus: "UNSPECIFIED_TAX_BASIS",
      taxBasisAmbiguous: true,
      isSettled: false,
      issuedInvoiceCount: 1,
      draftInvoiceCount: 0,
      outstandingInvoiceCount: 0,
      warnings: ["UNSPECIFIED"],
    });
    expect(ambiguous).toBeNull();
  });

  test("payment progress computes accurate percentage for partial and full payments", () => {
    const partial = getPaymentProgressPercent({
      currency: "INR",
      taxBasis: "INCLUSIVE_OF_TAX",
      contractValue: "100000.00",
      invoicedTaxableAmount: "50000.00",
      invoicedTaxAmount: "9000.00",
      invoicedTotalAmount: "59000.00",
      basisInvoicedAmount: "59000.00",
      draftInvoicedAmount: "0.00",
      receivedAmount: "40000.00",
      excludedPaymentsAmount: "0.00",
      outstandingAmount: "19000.00",
      unbilledAmount: "41000.00",
      remainingContractAmount: "60000.00",
      paymentStatus: "PARTIALLY_PAID",
      taxBasisAmbiguous: false,
      isSettled: false,
      issuedInvoiceCount: 1,
      draftInvoiceCount: 0,
      outstandingInvoiceCount: 1,
      warnings: [],
    });
    expect(partial).toBe(40);
  });

  test("project status and payment status metadata remain distinct", () => {
    expect(PROJECT_STATUS_META.COMPLETED.label).toBe("Completed");
    expect(PAYMENT_STATUS_META.PAID.label).toBe("Paid in Full");
    expect(ALLOWED_PROJECT_TRANSITIONS.CLOSED).toEqual([]);
  });

  test("project create and edit use the canonical CRM form modal", () => {
    const projectForm = fs.readFileSync(
      path.join(process.cwd(), "features/projects/components/ProjectFormDialog.tsx"),
      "utf8"
    );

    expect(projectForm).toContain('import { FormModal } from "@/shared/components/crm/FormModal"');
    expect(projectForm).toContain('title={isEdit ? "Edit Project" : "Create Project"}');
    expect(projectForm).toContain('size={isEdit ? "md" : "lg"}');
    expect(projectForm).not.toContain('from "@/shared/ui/dialog"');
  });

  test("project metrics use an integrated table footer above pagination", () => {
    const root = process.cwd();
    const page = fs.readFileSync(
      path.join(root, "features/projects/components/ProjectsPageClient.tsx"),
      "utf8"
    );
    const summary = fs.readFileSync(
      path.join(root, "features/projects/components/ProjectsKpiCards.tsx"),
      "utf8"
    );

    expect(page).toContain("<CRMTableCard>");
    expect(page.indexOf("<ProjectsSummaryFooter")).toBeGreaterThan(
      page.indexOf("<ProjectsDataTable")
    );
    expect(page.indexOf("<ProjectsSummaryFooter")).toBeLessThan(
      page.indexOf("<CRMPagination")
    );
    expect(summary).not.toContain("DashboardMetricCard");
    expect(summary).not.toContain("rounded-full");
    expect(summary).not.toContain("border-l");
    expect(summary).toContain('aria-label="Projects summary"');
    expect(summary).toContain("border-t border-border/80 bg-muted/25");
    expect(summary).toContain("text-violet-600");
    expect(summary).toContain("text-emerald-600");
    expect(summary).toContain("text-rose-600");
    expect(summary).toContain("text-blue-600");
  });

  test("projects table avoids duplicate client data and prioritizes project context", () => {
    const table = fs.readFileSync(
      path.join(process.cwd(), "features/projects/components/ProjectsDataTable.tsx"),
      "utf8"
    );

    expect(table).not.toContain('header: "Client"');
    expect(table).toContain('className: "w-[32%] min-w-[320px] px-5 py-3.5"');
    expect(table).toContain("Deal: ${project.deal.name}");
  });

  test("server-side financial permission checks and FOR UPDATE closure guards exist", () => {
    const root = process.cwd();
    const projectsSvc = fs.readFileSync(
      path.join(root, "lib/server/crm/projects.ts"),
      "utf8"
    );
    const invoiceRoute = fs.readFileSync(
      path.join(root, "app/api/crm/invoices/[id]/route.ts"),
      "utf8"
    );
    const paymentCreateRoute = fs.readFileSync(
      path.join(root, "app/api/crm/payments/invoice/[invoiceId]/route.ts"),
      "utf8"
    );
    const paymentDeleteRoute = fs.readFileSync(
      path.join(root, "app/api/crm/payments/[paymentId]/route.ts"),
      "utf8"
    );

    expect(projectsSvc).toContain("PROJECT_ACTIONS.VIEW_FINANCIALS");
    expect(projectsSvc).toContain("You do not have permission to filter projects by payment status.");
    expect(projectsSvc).toContain("You do not have permission to sort projects by financial fields.");
    expect(projectsSvc).toContain("FOR UPDATE");
    expect(invoiceRoute).toContain("assertProjectNotClosedForFinancialMutation");
    expect(paymentCreateRoute).toContain("assertProjectNotClosedForFinancialMutation");
    expect(paymentDeleteRoute).toContain("assertProjectNotClosedForFinancialMutation");
  });

  test("project details use the single-screen layout and compact authoritative financial overview", () => {
    const root = process.cwd();
    const detail = fs.readFileSync(path.join(root, "features/projects/components/ProjectDetailClient.tsx"), "utf8");
    const page = fs.readFileSync(path.join(root, "app/(dashboard)/projects/[id]/page.tsx"), "utf8");
    expect(detail).toContain("<ProjectPaymentsTab");
    expect(detail).toContain("<ProjectOverviewTab");
    expect(detail).toContain('label="Contract Value"');
    expect(detail).toContain('label="Total Received"');
    expect(detail).toContain('label="Remaining Balance"');
    expect(detail).toContain("getPaymentProgressPercent(fin)");
    expect(detail).toContain("hasPermission(PERMISSIONS.INVOICES_PAYMENT)");
    expect(page).toContain("<ProjectDetailClient projectId={id} initialTab={initialTab} />");
  });

  test("payment history uses project APIs and backend retains schedule and allocation endpoints", () => {
    const root = process.cwd();
    const tab = fs.readFileSync(path.join(root, "features/projects/components/ProjectPaymentsTab.tsx"), "utf8");
    const api = fs.readFileSync(path.join(root, "shared/lib/api/projects.api.ts"), "utf8");
    const paymentsRoute = fs.readFileSync(path.join(root, "app/api/crm/projects/[id]/payments/route.ts"), "utf8");
    expect(tab).toContain("useCreateProjectPayment");
    expect(tab).toContain("useUpdateProjectPayment");
    expect(tab).toContain("useReverseProjectReceipt");
    expect(tab).toContain("InvoiceDetailModal");
    expect(tab).toContain("amountLocked");
    expect(api).toContain("/crm/projects/${projectId}/payment-schedules");
    expect(api).toContain("/crm/projects/${projectId}/allocations");
    expect(paymentsRoute).toContain("invoice: { projectId: id }");
    expect(paymentsRoute).toContain("reversedBy: { select: { id: true, name: true } }");
  });
});
