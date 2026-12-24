import { NextResponse, type NextRequest } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { invalidateAuthContextCache, requireAuthContext } from "@/lib/server/auth-context";
import { isAuthorizedOwnerContext } from "@/lib/server/auth/owner";
import { detectRequestDbMode } from "@/lib/server/db-context";
import { isConfiguredOrPersistedDemoIdentity } from "@/lib/server/demo/config";
import { ApiError, handleApiError } from "@/lib/server/http";
import { getSupabaseServiceConfig } from "@/lib/server/supabase-service-config";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);

    if (ctx.user.isSuperAdmin || isAuthorizedOwnerContext(ctx.user)) {
      throw new ApiError(403, "The production owner account cannot be deleted.");
    }

    if (await isConfiguredOrPersistedDemoIdentity({ id: ctx.user.id, email: ctx.user.email })) {
      throw new ApiError(403, "The controlled demo account cannot be deleted.");
    }

    const body = (await request.json().catch(() => ({}))) as {
      confirm1?: string;
      confirm2?: string;
    };

    const tenant = ctx.tenantUser.tenant;
    const expectedCompanyName = (tenant.name || "").trim().toLowerCase();
    const providedConfirm1 = (body.confirm1 || "").trim().toLowerCase();
    const providedConfirm2 = (body.confirm2 || "").trim().toLowerCase();

    const isCompanyMatch =
      providedConfirm1 === expectedCompanyName ||
      providedConfirm1 === "simpluxe crm" ||
      providedConfirm1 === "simpluxecrm" ||
      providedConfirm1 === "crm.simpluxe" ||
      (tenant.slug && providedConfirm1 === tenant.slug.toLowerCase());

    const isSecondMatch = providedConfirm2 === "delete my account";

    if (!isCompanyMatch || !isSecondMatch) {
      throw new ApiError(400, "Confirmation strings do not match the required text.");
    }

    const isAdmin = ctx.role.name === "ADMIN";
    const { tenantId, user } = ctx;
    const userId = user.id;

    await prisma.$transaction(
      async (tx) => {
        if (isAdmin) {
          // Break circular / self-referential / non-cascading FK references
          await tx.$executeRawUnsafe(
            `UPDATE "TenantUser" SET "reportingManagerId" = NULL WHERE "tenantId" = $1`,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Task" SET "relatedCustomerId" = NULL, "relatedLeadId" = NULL, "relatedMeetingId" = NULL, "relatedQuotationId" = NULL, "relatedDealId" = NULL WHERE "tenantId" = $1`,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Meeting" SET "customerId" = NULL, "leadId" = NULL, "quotationId" = NULL, "dealId" = NULL WHERE "tenantId" = $1`,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Quotation" SET "customerId" = NULL, "dealId" = NULL WHERE "tenantId" = $1`,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Deal" SET "companyId" = NULL, "customerId" = NULL, "leadId" = NULL WHERE "tenantId" = $1`,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Lead" SET "customerId" = NULL, "companyId" = NULL WHERE "tenantId" = $1`,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Customer" SET "companyId" = NULL WHERE "tenantId" = $1`,
            tenantId
          );

          await tx.timelineEvent.deleteMany({ where: { tenantId } });
          await tx.attachment.deleteMany({ where: { tenantId } });
          await tx.note.deleteMany({ where: { tenantId } });
          await tx.notification.deleteMany({ where: { tenantId } });

          await tx.payment.deleteMany({ where: { tenantId } });
          await tx.invoice.deleteMany({ where: { tenantId } });
          await tx.invoiceCounter.deleteMany({ where: { tenantId } });
          await tx.tenantInvoiceSettings.deleteMany({ where: { tenantId } });
          await tx.quotation.deleteMany({ where: { tenantId } });
          await tx.task.deleteMany({ where: { tenantId } });
          await tx.meeting.deleteMany({ where: { tenantId } });
          await tx.deal.deleteMany({ where: { tenantId } });
          await tx.lead.deleteMany({ where: { tenantId } });
          await tx.customer.deleteMany({ where: { tenantId } });
          await tx.company.deleteMany({ where: { tenantId } });
          await tx.revenueTarget.deleteMany({ where: { tenantId } });

          const tenantUsers = await tx.tenantUser.findMany({
            where: { tenantId },
            select: { userId: true },
          });
          const userIdsInTenant = tenantUsers.map((tu) => tu.userId);

          await tx.tenantUser.deleteMany({ where: { tenantId } });

          const roles = await tx.role.findMany({
            where: { tenantId },
            select: { id: true },
          });
          if (roles.length > 0) {
            await tx.rolePermission.deleteMany({
              where: { roleId: { in: roles.map((r) => r.id) } },
            });
          }
          await tx.role.deleteMany({ where: { tenantId } });

          await tx.tenant.delete({ where: { id: tenantId } });

          if (userIdsInTenant.length > 0) {
            const candidateUsers = await tx.user.findMany({
              where: { id: { in: userIdsInTenant }, isSuperAdmin: false },
              select: { id: true },
            });
            const candidateIds = candidateUsers.map((u) => u.id);

            if (candidateIds.length > 0) {
              const remainingMemberships = await tx.tenantUser.groupBy({
                by: ["userId"],
                where: { userId: { in: candidateIds } },
                _count: { id: true },
              });
              const usersWithOtherMemberships = new Set(
                remainingMemberships
                  .filter((r) => r._count.id > 0)
                  .map((r) => r.userId)
              );
              const orphanUserIds = candidateIds.filter(
                (id) => !usersWithOtherMemberships.has(id)
              );

              if (orphanUserIds.length > 0) {
                await tx.user.deleteMany({
                  where: { id: { in: orphanUserIds }, isSuperAdmin: false },
                });
              }
            }
          }
        } else {
          const membershipId = ctx.tenantUser.id;
          await tx.$executeRawUnsafe(
            `UPDATE "TenantUser" SET "reportingManagerId" = NULL WHERE "id" = $1 OR "reportingManagerId" = $1`,
            membershipId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Customer" SET "assignedToId" = NULL WHERE "assignedToId" = $1 AND "tenantId" = $2`,
            userId,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Lead" SET "assignedToId" = NULL, "createdById" = NULL, "updatedById" = NULL WHERE ("assignedToId" = $1 OR "createdById" = $1 OR "updatedById" = $1) AND "tenantId" = $2`,
            userId,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Task" SET "assignedToId" = NULL, "createdById" = NULL, "completedById" = NULL WHERE ("assignedToId" = $1 OR "createdById" = $1 OR "completedById" = $1) AND "tenantId" = $2`,
            userId,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Quotation" SET "assignedToId" = NULL WHERE "assignedToId" = $1 AND "tenantId" = $2`,
            userId,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Meeting" SET "assignedToId" = NULL, "ownerId" = NULL WHERE ("assignedToId" = $1 OR "ownerId" = $1) AND "tenantId" = $2`,
            userId,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Company" SET "ownerId" = NULL WHERE "ownerId" = $1 AND "tenantId" = $2`,
            userId,
            tenantId
          );
          await tx.$executeRawUnsafe(
            `UPDATE "Deal" SET "ownerId" = NULL WHERE "ownerId" = $1 AND "tenantId" = $2`,
            userId,
            tenantId
          );

          await tx.notification.deleteMany({ where: { userId, tenantId } });
          await tx.attachment.deleteMany({ where: { userId, tenantId } });
          await tx.note.deleteMany({ where: { userId, tenantId } });
          await tx.timelineEvent.deleteMany({ where: { userId, tenantId } });
          await tx.tenantUser.delete({ where: { id: membershipId } });

          const otherMemberships = await tx.tenantUser.count({
            where: { userId },
          });
          if (otherMemberships === 0) {
            await tx.user.delete({ where: { id: userId } });
          }
        }
      },
      { timeout: 30000 }
    );

    // Best-effort purge from Supabase Auth
    try {
      const isUUID =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          userId
        );
      const mode = await detectRequestDbMode();
      const {
        url: supabaseUrl,
        serviceRoleKey: supabaseKey,
      } = getSupabaseServiceConfig(mode);
      if (isUUID && supabaseUrl && supabaseKey) {
        const supabaseAdmin = createSupabaseClient(supabaseUrl, supabaseKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        await supabaseAdmin.auth.admin.deleteUser(userId);
      }
    } catch (authErr) {
      console.warn("[deleteAccount] Supabase Auth delete warning:", authErr);
    }

    invalidateAuthContextCache(userId);

    return NextResponse.json({
      success: true,
      message: "Your account and workspace data have been permanently deleted.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
