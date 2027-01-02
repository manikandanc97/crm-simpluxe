import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  BACKUP_DATASET_KEYS,
  parseBackupZipBuffer,
  readBackupFileFromRequest,
  RESTORE_MODULE_LABELS,
  type BackupDatasetKey,
} from "@/lib/server/backup-archive";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);

    if (ctx.isDemo) {
      throw new ApiError(403, "Workspace backup restore is disabled in the demo workspace.");
    }

    const canRestore =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canRestore) {
      throw new ApiError(403, "Only workspace administrators can preview or restore backups.");
    }

    const buffer = await readBackupFileFromRequest(request);
    const parsed = parseBackupZipBuffer(buffer);
    const tenantId = ctx.tenantId;

    const [
      currentTenant,
      currentInvoiceSettings,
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
    ] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, slug: true } }),
      prisma.tenantInvoiceSettings.count({ where: { tenantId } }),
      prisma.revenueTarget.count({ where: { tenantId } }),
      prisma.company.count({ where: { tenantId } }),
      prisma.customer.count({ where: { tenantId } }),
      prisma.lead.count({ where: { tenantId } }),
      prisma.deal.count({ where: { tenantId } }),
      prisma.project.count({ where: { tenantId } }),
      prisma.projectMilestone.count({ where: { tenantId } }),
      prisma.projectPaymentSchedule.count({ where: { tenantId } }),
      prisma.projectPaymentAllocation.count({ where: { tenantId } }),
      prisma.quotation.count({ where: { tenantId } }),
      prisma.invoice.count({ where: { tenantId } }),
      prisma.invoiceItem.count({ where: { invoice: { tenantId } } }),
      prisma.payment.count({ where: { tenantId } }),
      prisma.task.count({ where: { tenantId } }),
      prisma.meeting.count({ where: { tenantId } }),
      prisma.note.count({ where: { tenantId } }),
      prisma.timelineEvent.count({ where: { tenantId } }),
      prisma.attachment.count({ where: { tenantId } }),
    ]);

    const currentCounts: Record<BackupDatasetKey, number> = {
      tenant: currentTenant ? 1 : 0,
      invoiceSettings: currentInvoiceSettings,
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

    const tenantMatch = parsed.manifest.tenantId === tenantId;
    const warnings: string[] = [];

    if (!parsed.checksumValid) {
      warnings.push(
        "SHA-256 checksum mismatch! This archive may be corrupted or modified after export."
      );
    }
    if (!tenantMatch) {
      warnings.push(
        `This backup belongs to workspace "${parsed.manifest.tenantName || parsed.manifest.tenantSlug || parsed.manifest.tenantId}", not the current workspace "${currentTenant?.name || tenantId}". Cross-workspace restore is blocked for safety.`
      );
    }

    const modules = BACKUP_DATASET_KEYS.filter((key) => key !== "tenant").map((key) => ({
      key,
      label: RESTORE_MODULE_LABELS[key],
      backupCount: parsed.recordCounts[key] ?? 0,
      currentCount: currentCounts[key] ?? 0,
    }));

    const canProceed = parsed.checksumValid && tenantMatch;

    return NextResponse.json({
      success: true,
      data: {
        canProceed,
        checksumValid: parsed.checksumValid,
        tenantMatch,
        manifest: {
          format: parsed.manifest.format,
          schemaVersion: parsed.manifest.schemaVersion,
          createdAt: parsed.manifest.createdAt,
          tenantId: parsed.manifest.tenantId,
          tenantName: parsed.manifest.tenantName ?? null,
          tenantSlug: parsed.manifest.tenantSlug ?? null,
          exportedBy: parsed.manifest.exportedBy ?? null,
          totalRecords: parsed.totalRecords,
          sha256: parsed.manifest.sha256,
        },
        fileSizeBytes: parsed.fileSizeBytes,
        modules,
        warnings,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
