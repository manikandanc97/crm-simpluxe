import { createHash } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { strToU8, zipSync } from "fflate";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeDecrypt(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") {
    return value ?? null;
  }
  return decryptField(value);
}

function buildBackupFilename(slug: string, date: Date): string {
  const safeSlug = slug.replace(/[^a-z0-9-_]/gi, "-").toLowerCase() || "workspace";
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    "-",
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join("");
  return `simpluxe-backup-${safeSlug}-${stamp}.zip`;
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);

    if (ctx.isDemo) {
      throw new ApiError(403, "Workspace backups are disabled in the demo workspace.");
    }

    const canBackup =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canBackup) {
      throw new ApiError(403, "Only workspace administrators can export backups.");
    }

    const tenantId = ctx.tenantId;
    const now = new Date();

    const [
      tenant,
      invoiceSettings,
      revenueTargets,
      companiesRaw,
      customersRaw,
      leadsRaw,
      deals,
      projects,
      projectMilestones,
      projectPaymentSchedules,
      projectPaymentAllocations,
      quotations,
      invoices,
      invoiceItems,
      payments,
      tasks,
      meetingsRaw,
      notes,
      timelineEvents,
      attachments,
    ] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          name: true,
          slug: true,
          plan: true,
          status: true,
          taxId: true,
          address: true,
          currency: true,
          timezone: true,
          brandPrimaryColor: true,
          quotationTheme: true,
          mfaPolicy: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.tenantInvoiceSettings.findUnique({
        where: { tenantId },
      }),
      prisma.revenueTarget.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.company.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.customer.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.lead.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.deal.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.project.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.projectMilestone.findMany({
        where: { tenantId },
        orderBy: [{ projectId: "asc" }, { sortOrder: "asc" }],
      }),
      prisma.projectPaymentSchedule.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.projectPaymentAllocation.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.quotation.findMany({
        where: { tenantId },
        select: {
          id: true,
          tenantId: true,
          customerId: true,
          assignedToId: true,
          quoteNumber: true,
          client: true,
          projectTitle: true,
          projectDescription: true,
          customerPhone: true,
          industry: true,
          quotationDate: true,
          amount: true,
          status: true,
          validTill: true,
          deletedAt: true,
          createdAt: true,
          updatedAt: true,
          discount: true,
          items: true,
          leadId: true,
          notes: true,
          tax: true,
          brandingSnapshot: true,
          revisionNumber: true,
          parentQuotationId: true,
          supersededAt: true,
          issuedAt: true,
          issuedSnapshot: true,
          integrityHash: true,
          dealId: true,
          teamId: true,
          branchId: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.invoice.findMany({
        where: { tenantId },
        select: {
          id: true,
          tenantId: true,
          customerId: true,
          companyId: true,
          dealId: true,
          projectId: true,
          quotationId: true,
          invoiceNumber: true,
          invoiceDate: true,
          dueDate: true,
          currency: true,
          paymentTerms: true,
          status: true,
          amount: true,
          subtotal: true,
          discountType: true,
          discountValue: true,
          discountAmount: true,
          taxableAmount: true,
          cgstAmount: true,
          sgstAmount: true,
          igstAmount: true,
          otherTaxAmount: true,
          roundOff: true,
          totalAmount: true,
          paidAmount: true,
          balanceAmount: true,
          notes: true,
          termsAndConditions: true,
          customerBillingAddress: true,
          orgBillingAddress: true,
          pdfUrl: true,
          createdById: true,
          issuedAt: true,
          sentAt: true,
          viewedAt: true,
          paidAt: true,
          cancelledAt: true,
          issuedSnapshot: true,
          integrityHash: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.invoiceItem.findMany({
        where: { invoice: { tenantId } },
        orderBy: [{ invoiceId: "asc" }, { sortOrder: "asc" }],
      }),
      prisma.payment.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.task.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.meeting.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.note.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.timelineEvent.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.attachment.findMany({
        where: { tenantId },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    if (!tenant) {
      throw new ApiError(404, "Workspace not found.");
    }

    // Decrypt AES-256-GCM PII fields for portable local backups
    const companies = companiesRaw.map((company) => ({
      ...company,
      name: safeDecrypt(company.name) ?? "",
    }));

    const customers = customersRaw.map((customer) => ({
      ...customer,
      name: safeDecrypt(customer.name) ?? "",
      company: safeDecrypt(customer.company) ?? "",
      email: safeDecrypt(customer.email),
    }));

    const leads = leadsRaw.map((lead) => ({
      ...lead,
      name: safeDecrypt(lead.name) ?? "",
      company: safeDecrypt(lead.company) ?? "",
      email: safeDecrypt(lead.email) ?? "",
    }));

    const meetings = meetingsRaw.map((meeting) => ({
      ...meeting,
      location: safeDecrypt(meeting.location),
    }));

    const datasets: Record<string, unknown> = {
      tenant,
      invoiceSettings,
      revenueTargets,
      companies,
      customers,
      leads,
      deals,
      projects,
      projectMilestones,
      projectPaymentSchedules,
      projectPaymentAllocations,
      quotations,
      invoices,
      invoiceItems,
      payments,
      tasks,
      meetings,
      notes,
      timelineEvents,
      attachments,
    };

    const recordCounts: Record<string, number> = {
      tenant: 1,
      invoiceSettings: invoiceSettings ? 1 : 0,
      revenueTargets: revenueTargets.length,
      companies: companies.length,
      customers: customers.length,
      leads: leads.length,
      deals: deals.length,
      projects: projects.length,
      projectMilestones: projectMilestones.length,
      projectPaymentSchedules: projectPaymentSchedules.length,
      projectPaymentAllocations: projectPaymentAllocations.length,
      quotations: quotations.length,
      invoices: invoices.length,
      invoiceItems: invoiceItems.length,
      payments: payments.length,
      tasks: tasks.length,
      meetings: meetings.length,
      notes: notes.length,
      timelineEvents: timelineEvents.length,
      attachments: attachments.length,
    };

    const totalRecords = Object.values(recordCounts).reduce((sum, count) => sum + count, 0);

    const hash = createHash("sha256");
    const zipFiles: Record<string, Uint8Array> = {};

    for (const [name, data] of Object.entries(datasets)) {
      const serialized = JSON.stringify(data, null, 2);
      hash.update(name);
      hash.update("\n");
      hash.update(serialized);
      hash.update("\n");
      zipFiles[`data/${name}.json`] = strToU8(serialized);
    }

    const checksum = hash.digest("hex");

    const manifest = {
      format: "simpluxe-crm-backup",
      schemaVersion: "1.0",
      createdAt: now.toISOString(),
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
      exportedBy: {
        id: ctx.user.id,
        name: ctx.user.name,
        email: ctx.user.email,
      },
      recordCounts,
      totalRecords,
      sha256: checksum,
      excludedSensitiveTables: [
        "UserSession",
        "MfaRecoveryCode",
        "DemoAccountConfig",
        "DemoManagementAuditLog",
      ],
    };

    zipFiles["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));

    const archive = zipSync(zipFiles, { level: 6 });
    const filename = buildBackupFilename(tenant.slug, now);

    return new NextResponse(Buffer.from(archive), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
        "X-Backup-Filename": filename,
        "X-Backup-Total-Records": String(totalRecords),
        "X-Backup-Checksum": checksum,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
