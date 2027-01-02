import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  MAX_BACKUP_FILE_BYTES,
  parseBackupZipBuffer,
  RESTORE_MODULE_LABELS,
  type BackupDatasetKey,
} from "@/lib/server/backup-archive";
import { encryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RestoreMode = "merge" | "replace";

function asRows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Record<string, unknown> =>
      typeof item === "object" && item !== null && !Array.isArray(item)
  );
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function safeEncrypt(value: unknown): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  return encryptField(String(value));
}

function safeEncryptRequired(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  return encryptField(String(value)) ?? "";
}

function sanitizeNullableUserId(
  value: unknown,
  validUserIds: Set<string>
): string | null {
  if (typeof value !== "string" || !value) return null;
  return validUserIds.has(value) ? value : null;
}

function sanitizeRequiredUserId(
  value: unknown,
  validUserIds: Set<string>,
  fallbackUserId: string
): string {
  if (typeof value === "string" && validUserIds.has(value)) return value;
  return fallbackUserId;
}

function coerceDateFields(row: Record<string, unknown>, fields: string[]): void {
  for (const field of fields) {
    const val = row[field];
    if (typeof val === "string" && val.length > 0) {
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) {
        row[field] = parsed;
      }
    }
  }
}

function omitNullishUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...obj };
  for (const key of Object.keys(copy)) {
    if (copy[key] === undefined) {
      delete copy[key];
    }
  }
  return copy;
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  try {
    const ctx = await requireAuthContext(request);

    if (ctx.isDemo) {
      throw new ApiError(403, "Workspace backup restore is disabled in the demo workspace.");
    }

    const canRestore =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canRestore) {
      throw new ApiError(403, "Only workspace administrators can restore backups.");
    }

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      throw new ApiError(400, "Expected multipart/form-data with a backup ZIP file.");
    }

    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      throw new ApiError(400, "Please upload a valid backup .zip file.");
    }
    if (file.size === 0) {
      throw new ApiError(400, "Uploaded backup file is empty.");
    }
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      throw new ApiError(
        413,
        `Backup file exceeds the ${Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024))} MB limit.`
      );
    }

    const modeRaw = String(formData.get("mode") ?? "merge").toLowerCase();
    if (modeRaw !== "merge" && modeRaw !== "replace") {
      throw new ApiError(400, 'Invalid restore mode. Expected "merge" or "replace".');
    }
    const mode: RestoreMode = modeRaw;

    if (mode === "replace") {
      const confirmPhrase = String(formData.get("confirmPhrase") ?? "").trim();
      if (confirmPhrase !== "RESTORE") {
        throw new ApiError(
          400,
          'Please type "RESTORE" to confirm full workspace replacement.'
        );
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = parseBackupZipBuffer(buffer);
    const tenantId = ctx.tenantId;

    if (!parsed.checksumValid) {
      throw new ApiError(
        400,
        "Backup integrity check failed (SHA-256 checksum mismatch). Restore aborted."
      );
    }

    if (parsed.manifest.tenantId !== tenantId) {
      throw new ApiError(
        403,
        "This backup belongs to a different workspace. Cross-workspace restore is blocked for security."
      );
    }

    // Load valid user IDs once so restored rows never fail FK constraints on removed users
    const existingUsers = await prisma.user.findMany({
      select: { id: true },
    });
    const validUserIds = new Set(existingUsers.map((u) => u.id));
    const fallbackUserId = ctx.user.id;

    const summary: Record<string, { label: string; restored: number; skipped: number }> = {};
    const recordStat = (key: BackupDatasetKey, total: number, inserted: number) => {
      summary[key] = {
        label: RESTORE_MODULE_LABELS[key],
        restored: inserted,
        skipped: Math.max(0, total - inserted),
      };
    };

    await prisma.$transaction(
      async (tx) => {
        if (mode === "replace") {
          // Delete tenant-scoped CRM data in strict reverse FK dependency order.
          // Users, roles, memberships, sessions, MFA codes, and audit logs are preserved.
          await tx.attachment.deleteMany({ where: { tenantId } });
          await tx.timelineEvent.deleteMany({ where: { tenantId } });
          await tx.note.deleteMany({ where: { tenantId } });
          await tx.meeting.deleteMany({ where: { tenantId } });
          await tx.task.deleteMany({ where: { tenantId } });
          await tx.projectPaymentAllocation.deleteMany({ where: { tenantId } });
          await tx.payment.deleteMany({ where: { tenantId } });
          await tx.projectPaymentSchedule.deleteMany({ where: { tenantId } });
          await tx.invoiceItem.deleteMany({ where: { invoice: { tenantId } } });
          await tx.invoice.deleteMany({ where: { tenantId } });
          await tx.quotation.updateMany({
            where: { tenantId },
            data: { parentQuotationId: null },
          });
          await tx.quotation.deleteMany({ where: { tenantId } });
          await tx.projectMilestone.deleteMany({ where: { tenantId } });
          await tx.project.deleteMany({ where: { tenantId } });
          await tx.deal.deleteMany({ where: { tenantId } });
          await tx.lead.deleteMany({ where: { tenantId } });
          await tx.customer.deleteMany({ where: { tenantId } });
          await tx.company.deleteMany({ where: { tenantId } });
          await tx.revenueTarget.deleteMany({ where: { tenantId } });
          await tx.tenantInvoiceSettings.deleteMany({ where: { tenantId } });
        }

        // 1. Safe tenant branding/locale settings update (only on replace)
        const tenantObj = asObject(parsed.datasets.tenant);
        if (tenantObj && mode === "replace") {
          await tx.tenant.update({
            where: { id: tenantId },
            data: {
              taxId: typeof tenantObj.taxId === "string" || tenantObj.taxId === null ? (tenantObj.taxId as string | null) : undefined,
              address: typeof tenantObj.address === "string" || tenantObj.address === null ? (tenantObj.address as string | null) : undefined,
              currency: typeof tenantObj.currency === "string" ? tenantObj.currency : undefined,
              timezone: typeof tenantObj.timezone === "string" ? tenantObj.timezone : undefined,
              brandPrimaryColor:
                typeof tenantObj.brandPrimaryColor === "string" || tenantObj.brandPrimaryColor === null
                  ? (tenantObj.brandPrimaryColor as string | null)
                  : undefined,
              quotationTheme:
                tenantObj.quotationTheme === null
                  ? Prisma.DbNull
                  : tenantObj.quotationTheme !== undefined
                    ? (tenantObj.quotationTheme as Prisma.InputJsonValue)
                    : undefined,
            },
          });
        }

        // 2. Invoice settings
        const invoiceSettingsObj = asObject(parsed.datasets.invoiceSettings);
        if (invoiceSettingsObj) {
          const data = omitNullishUndefined({ ...invoiceSettingsObj, tenantId });
          coerceDateFields(data, ["createdAt", "updatedAt"]);
          if (mode === "replace") {
            await tx.tenantInvoiceSettings.create({
              data: data as Prisma.TenantInvoiceSettingsUncheckedCreateInput,
            });
            recordStat("invoiceSettings", 1, 1);
          } else {
            const existing = await tx.tenantInvoiceSettings.findUnique({
              where: { tenantId },
              select: { id: true },
            });
            if (!existing) {
              await tx.tenantInvoiceSettings.create({
                data: data as Prisma.TenantInvoiceSettingsUncheckedCreateInput,
              });
              recordStat("invoiceSettings", 1, 1);
            } else {
              recordStat("invoiceSettings", 1, 0);
            }
          }
        }

        // 3. Revenue targets
        const revenueTargetRows = asRows(parsed.datasets.revenueTargets).map((row) => {
          const copy = omitNullishUndefined({ ...row, tenantId });
          coerceDateFields(copy, ["createdAt", "updatedAt"]);
          return copy;
        });
        if (revenueTargetRows.length > 0) {
          const res = await tx.revenueTarget.createMany({
            data: revenueTargetRows as Prisma.RevenueTargetCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("revenueTargets", revenueTargetRows.length, res.count);
        }

        // 4. Companies (re-encrypt name)
        const companyRows = asRows(parsed.datasets.companies).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            name: safeEncryptRequired(row.name),
            ownerId: sanitizeNullableUserId(row.ownerId, validUserIds),
          });
          coerceDateFields(copy, ["createdAt", "updatedAt", "deletedAt"]);
          return copy;
        });
        if (companyRows.length > 0) {
          const res = await tx.company.createMany({
            data: companyRows as Prisma.CompanyCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("companies", companyRows.length, res.count);
        }

        // 5. Customers (re-encrypt name, company, email)
        const customerRows = asRows(parsed.datasets.customers).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            name: safeEncryptRequired(row.name),
            company: safeEncryptRequired(row.company),
            email: safeEncrypt(row.email),
            assignedToId: sanitizeNullableUserId(row.assignedToId, validUserIds),
          });
          coerceDateFields(copy, ["createdAt", "updatedAt", "deletedAt", "lastOrderDate"]);
          return copy;
        });
        if (customerRows.length > 0) {
          const res = await tx.customer.createMany({
            data: customerRows as Prisma.CustomerCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("customers", customerRows.length, res.count);
        }

        // 6. Leads (re-encrypt name, company, email)
        const leadRows = asRows(parsed.datasets.leads).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            name: safeEncryptRequired(row.name),
            company: safeEncryptRequired(row.company),
            email: safeEncryptRequired(row.email),
            assignedToId: sanitizeNullableUserId(row.assignedToId, validUserIds),
            createdById: sanitizeNullableUserId(row.createdById, validUserIds),
            updatedById: sanitizeNullableUserId(row.updatedById, validUserIds),
          });
          coerceDateFields(copy, [
            "createdAt",
            "updatedAt",
            "deletedAt",
            "lastContactedAt",
            "nextFollowUpAt",
            "convertedAt",
          ]);
          return copy;
        });
        if (leadRows.length > 0) {
          const res = await tx.lead.createMany({
            data: leadRows as Prisma.LeadCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("leads", leadRows.length, res.count);
        }

        // 7. Deals
        const dealRows = asRows(parsed.datasets.deals).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            ownerId: sanitizeNullableUserId(row.ownerId, validUserIds),
          });
          coerceDateFields(copy, [
            "createdAt",
            "updatedAt",
            "deletedAt",
            "expectedCloseDate",
            "closedAt",
          ]);
          return copy;
        });
        if (dealRows.length > 0) {
          const res = await tx.deal.createMany({
            data: dealRows as Prisma.DealCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("deals", dealRows.length, res.count);
        }

        // 8. Projects
        const projectRows = asRows(parsed.datasets.projects).map((row) => {
          const copy = omitNullishUndefined({ ...row, tenantId });
          coerceDateFields(copy, [
            "createdAt",
            "updatedAt",
            "deletedAt",
            "startDate",
            "endDate",
            "dueDate",
          ]);
          return copy;
        });
        if (projectRows.length > 0) {
          const res = await tx.project.createMany({
            data: projectRows as Prisma.ProjectCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("projects", projectRows.length, res.count);
        }

        // 9. Project milestones
        const milestoneRows = asRows(parsed.datasets.projectMilestones).map((row) => {
          const copy = omitNullishUndefined({ ...row, tenantId });
          coerceDateFields(copy, ["createdAt", "updatedAt", "dueDate", "completedAt"]);
          return copy;
        });
        if (milestoneRows.length > 0) {
          const res = await tx.projectMilestone.createMany({
            data: milestoneRows as Prisma.ProjectMilestoneCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("projectMilestones", milestoneRows.length, res.count);
        }

        // 10. Project payment schedules
        const scheduleRows = asRows(parsed.datasets.projectPaymentSchedules).map((row) => {
          const copy = omitNullishUndefined({ ...row, tenantId });
          coerceDateFields(copy, ["createdAt", "updatedAt", "dueDate"]);
          return copy;
        });
        if (scheduleRows.length > 0) {
          const res = await tx.projectPaymentSchedule.createMany({
            data: scheduleRows as Prisma.ProjectPaymentScheduleCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("projectPaymentSchedules", scheduleRows.length, res.count);
        }

        // 11. Quotations (insert with parentQuotationId null first, then link revisions)
        const rawQuotations = asRows(parsed.datasets.quotations);
        const quotationParentLinks: { id: string; parentQuotationId: string }[] = [];
        const quotationRows = rawQuotations.map((row) => {
          if (typeof row.id === "string" && typeof row.parentQuotationId === "string" && row.parentQuotationId) {
            quotationParentLinks.push({
              id: row.id,
              parentQuotationId: row.parentQuotationId,
            });
          }
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            parentQuotationId: null,
            assignedToId: sanitizeNullableUserId(row.assignedToId, validUserIds),
          });
          coerceDateFields(copy, [
            "createdAt",
            "updatedAt",
            "deletedAt",
            "quotationDate",
            "validTill",
            "supersededAt",
            "issuedAt",
          ]);
          return copy;
        });
        if (quotationRows.length > 0) {
          const res = await tx.quotation.createMany({
            data: quotationRows as Prisma.QuotationCreateManyInput[],
            skipDuplicates: true,
          });
          for (const link of quotationParentLinks) {
            await tx.quotation.updateMany({
              where: { id: link.id, tenantId },
              data: { parentQuotationId: link.parentQuotationId },
            });
          }
          recordStat("quotations", quotationRows.length, res.count);
        }

        // 12. Invoices
        const invoiceRows = asRows(parsed.datasets.invoices).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            createdById: sanitizeNullableUserId(row.createdById, validUserIds),
          });
          coerceDateFields(copy, [
            "createdAt",
            "updatedAt",
            "invoiceDate",
            "dueDate",
            "issuedAt",
            "sentAt",
            "viewedAt",
            "paidAt",
            "cancelledAt",
          ]);
          return copy;
        });
        if (invoiceRows.length > 0) {
          const res = await tx.invoice.createMany({
            data: invoiceRows as Prisma.InvoiceCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("invoices", invoiceRows.length, res.count);
        }

        // 13. Invoice items (only for invoices belonging to this tenant)
        const tenantInvoices = await tx.invoice.findMany({
          where: { tenantId },
          select: { id: true },
        });
        const tenantInvoiceIds = new Set(tenantInvoices.map((inv) => inv.id));
        const invoiceItemRows = asRows(parsed.datasets.invoiceItems)
          .filter((row) => typeof row.invoiceId === "string" && tenantInvoiceIds.has(row.invoiceId))
          .map((row) => {
            const copy = omitNullishUndefined({ ...row });
            coerceDateFields(copy, ["createdAt", "updatedAt"]);
            return copy;
          });
        if (invoiceItemRows.length > 0) {
          const res = await tx.invoiceItem.createMany({
            data: invoiceItemRows as Prisma.InvoiceItemCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("invoiceItems", invoiceItemRows.length, res.count);
        }

        // 14. Payments
        const paymentRows = asRows(parsed.datasets.payments).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            recordedById: sanitizeNullableUserId(row.recordedById, validUserIds),
          });
          coerceDateFields(copy, ["createdAt", "updatedAt", "paymentDate"]);
          return copy;
        });
        if (paymentRows.length > 0) {
          const res = await tx.payment.createMany({
            data: paymentRows as Prisma.PaymentCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("payments", paymentRows.length, res.count);
        }

        // 15. Project payment allocations
        const allocationRows = asRows(parsed.datasets.projectPaymentAllocations).map((row) => {
          const copy = omitNullishUndefined({ ...row, tenantId });
          coerceDateFields(copy, ["createdAt", "updatedAt"]);
          return copy;
        });
        if (allocationRows.length > 0) {
          const res = await tx.projectPaymentAllocation.createMany({
            data: allocationRows as Prisma.ProjectPaymentAllocationCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("projectPaymentAllocations", allocationRows.length, res.count);
        }

        // 16. Tasks
        const taskRows = asRows(parsed.datasets.tasks).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            assignedToId: sanitizeNullableUserId(row.assignedToId, validUserIds),
            createdById: sanitizeNullableUserId(row.createdById, validUserIds),
            completedById: sanitizeNullableUserId(row.completedById, validUserIds),
          });
          coerceDateFields(copy, ["createdAt", "updatedAt", "deletedAt", "dueDate", "completedAt"]);
          return copy;
        });
        if (taskRows.length > 0) {
          const res = await tx.task.createMany({
            data: taskRows as Prisma.TaskCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("tasks", taskRows.length, res.count);
        }

        // 17. Meetings (re-encrypt location)
        const meetingRows = asRows(parsed.datasets.meetings).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            location: safeEncrypt(row.location),
            assignedToId: sanitizeNullableUserId(row.assignedToId, validUserIds),
            ownerId: sanitizeNullableUserId(row.ownerId, validUserIds),
          });
          coerceDateFields(copy, ["createdAt", "updatedAt", "deletedAt", "date", "endDate"]);
          return copy;
        });
        if (meetingRows.length > 0) {
          const res = await tx.meeting.createMany({
            data: meetingRows as Prisma.MeetingCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("meetings", meetingRows.length, res.count);
        }

        // 18. Notes
        const noteRows = asRows(parsed.datasets.notes).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            userId: sanitizeRequiredUserId(row.userId, validUserIds, fallbackUserId),
          });
          coerceDateFields(copy, ["createdAt", "updatedAt", "deletedAt"]);
          return copy;
        });
        if (noteRows.length > 0) {
          const res = await tx.note.createMany({
            data: noteRows as Prisma.NoteCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("notes", noteRows.length, res.count);
        }

        // 19. Timeline events
        const timelineRows = asRows(parsed.datasets.timelineEvents).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            userId: sanitizeNullableUserId(row.userId, validUserIds),
          });
          coerceDateFields(copy, ["createdAt", "updatedAt", "deletedAt"]);
          return copy;
        });
        if (timelineRows.length > 0) {
          const res = await tx.timelineEvent.createMany({
            data: timelineRows as Prisma.TimelineEventCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("timelineEvents", timelineRows.length, res.count);
        }

        // 20. Attachment metadata
        const attachmentRows = asRows(parsed.datasets.attachments).map((row) => {
          const copy = omitNullishUndefined({
            ...row,
            tenantId,
            userId: sanitizeRequiredUserId(row.userId, validUserIds, fallbackUserId),
          });
          coerceDateFields(copy, ["createdAt", "updatedAt", "deletedAt"]);
          return copy;
        });
        if (attachmentRows.length > 0) {
          const res = await tx.attachment.createMany({
            data: attachmentRows as Prisma.AttachmentCreateManyInput[],
            skipDuplicates: true,
          });
          recordStat("attachments", attachmentRows.length, res.count);
        }
      },
      {
        maxWait: 10000,
        timeout: 60000,
      }
    );

    const totalRestored = Object.values(summary).reduce((sum, s) => sum + s.restored, 0);
    const totalSkipped = Object.values(summary).reduce((sum, s) => sum + s.skipped, 0);

    return NextResponse.json({
      success: true,
      data: {
        mode,
        totalRestored,
        totalSkipped,
        durationMs: Date.now() - startedAt,
        summary,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
