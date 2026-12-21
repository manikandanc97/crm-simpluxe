import { NextResponse, type NextRequest } from "next/server";
import { getMfaStatusData } from "@/lib/server/auth/mfa";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const userId = ctx.user.id;
    const { tenantId } = ctx;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        securityStatus: true,
        notificationPrefs: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new ApiError(404, "User record not found.");
    }

    const membership = await prisma.tenantUser.findUnique({
      where: {
        tenantId_userId: {
          tenantId,
          userId,
        },
      },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        role: {
          select: {
            name: true,
          },
        },
        department: {
          select: {
            name: true,
          },
        },
      },
    });

    const [
      tasksCreatedCount,
      tasksAssignedCount,
      leadsCreatedCount,
      notesAuthorCount,
      meetingsAssignedCount,
      mfaStatus,
      recentTimelineEvents,
    ] = await Promise.all([
      prisma.task.count({
        where: { tenantId, createdById: userId, deletedAt: null },
      }),
      prisma.task.count({
        where: { tenantId, assignedToId: userId, deletedAt: null },
      }),
      prisma.lead.count({
        where: { tenantId, createdById: userId, deletedAt: null },
      }),
      prisma.note.count({
        where: { tenantId, userId, deletedAt: null },
      }),
      prisma.meeting.count({
        where: { tenantId, assignedToId: userId },
      }),
      getMfaStatusData(userId, tenantId),
      prisma.timelineEvent.findMany({
        where: { tenantId, userId },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          action: true,
          description: true,
          createdAt: true,
        },
      }),
    ]);

    const exportData = {
      exportMetadata: {
        exportedAt: new Date().toISOString(),
        exportId: `EXP-${Date.now()}-${userId.slice(0, 8)}`,
        system: "crm.simpluxe Privacy Center",
        compliance: "GDPR / DPDP Personal Data Portability",
      },
      userProfile: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        status: user.status,
        securityStatus: user.securityStatus,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      workspaceMembership: membership
        ? {
            workspaceId: membership.tenant.id,
            workspaceName: membership.tenant.name,
            workspaceSlug: membership.tenant.slug,
            role: membership.role?.name || "MEMBER",
            department: membership.department?.name || null,
            isOrgOwner: membership.isOrgOwner,
            joinedAt: membership.joinedAt,
          }
        : null,
      securityOverview: {
        twoFactorAuthEnabled: mfaStatus.hasVerifiedFactor,
        factorCount: mfaStatus.factors.length,
        recoveryCodesConfigured: mfaStatus.recoveryCodesRemaining > 0,
        remainingRecoveryCodes: mfaStatus.recoveryCodesRemaining,
        orgMfaPolicy: mfaStatus.orgMfaPolicy,
      },
      notificationPreferences: user.notificationPrefs || {},
      workspaceActivitySummary: {
        tasksCreated: tasksCreatedCount,
        tasksAssigned: tasksAssignedCount,
        leadsCreated: leadsCreatedCount,
        notesAuthored: notesAuthorCount,
        meetingsAssigned: meetingsAssignedCount,
        recentTimelineEvents,
      },
    };

    return NextResponse.json({
      success: true,
      data: exportData,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
