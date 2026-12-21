import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as {
      primaryId?: string;
      secondaryId?: string;
    };

    const { primaryId, secondaryId } = body;
    if (!primaryId || !secondaryId) {
      throw new ApiError(400, "Both primaryId and secondaryId are required.");
    }
    if (primaryId === secondaryId) {
      throw new ApiError(400, "Cannot merge a company with itself.");
    }

    const result = await prisma.$transaction(async (tx) => {
      const [primary, secondary] = await Promise.all([
        tx.company.findFirst({
          where: { id: primaryId, tenantId: ctx.tenantId, deletedAt: null },
        }),
        tx.company.findFirst({
          where: { id: secondaryId, tenantId: ctx.tenantId, deletedAt: null },
        }),
      ]);

      if (!primary || !secondary) {
        throw new ApiError(404, "Primary or secondary company not found.");
      }

      await tx.customer.updateMany({
        where: { companyId: secondaryId, tenantId: ctx.tenantId },
        data: { companyId: primaryId },
      });

      await tx.deal.updateMany({
        where: { companyId: secondaryId, tenantId: ctx.tenantId },
        data: { companyId: primaryId },
      });

      await tx.invoice.updateMany({
        where: { companyId: secondaryId, tenantId: ctx.tenantId },
        data: { companyId: primaryId },
      });

      await tx.lead.updateMany({
        where: { companyId: secondaryId, tenantId: ctx.tenantId },
        data: { companyId: primaryId },
      });

      await tx.timelineEvent.updateMany({
        where: { companyId: secondaryId, tenantId: ctx.tenantId },
        data: { companyId: primaryId },
      });

      const updates: Prisma.CompanyUpdateInput = {};
      if (!primary.industry && secondary.industry) {
        updates.industry = secondary.industry;
      }
      if (!primary.website && secondary.website) {
        updates.website = secondary.website;
      }
      if (!primary.phone && secondary.phone) updates.phone = secondary.phone;
      if (!primary.email && secondary.email) updates.email = secondary.email;
      if (!primary.address && secondary.address) {
        updates.address = secondary.address;
      }
      if (!primary.notes && secondary.notes) updates.notes = secondary.notes;

      if (Object.keys(updates).length > 0) {
        await tx.company.update({
          where: { id: primaryId, tenantId: ctx.tenantId },
          data: updates,
        });
      }

      await tx.company.update({
        where: { id: secondaryId, tenantId: ctx.tenantId },
        data: { deletedAt: new Date() },
      });

      return { success: true, primaryId, secondaryId };
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
