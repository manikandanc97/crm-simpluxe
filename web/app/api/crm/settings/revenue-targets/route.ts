import type { TargetPeriod } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const targets = await prisma.$queryRaw<
      Array<{
        id: string;
        tenantId: string;
        periodType: TargetPeriod;
        value: number;
        currency: string;
        startDate: Date;
        endDate: Date;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        currentRevenue: number;
      }>
    >`
      SELECT
        t."id",
        t."tenantId",
        t."periodType",
        t."value"::double precision AS "value",
        t."currency",
        t."startDate",
        t."endDate",
        t."isActive",
        t."createdAt",
        t."updatedAt",
        COALESCE((
          SELECT SUM(p."amount")::double precision
          FROM "Payment" p
          WHERE p."tenantId" = ${ctx.tenantId}
            AND p."status" = 'SUCCESS'
            AND p."reversedAt" IS NULL
            AND p."paymentDate" >= t."startDate"
            AND p."paymentDate" < ((t."endDate" AT TIME ZONE 'UTC')::date + INTERVAL '1 day') AT TIME ZONE 'UTC'
        ), 0) AS "currentRevenue"
      FROM "RevenueTarget" t
      WHERE t."tenantId" = ${ctx.tenantId}
      ORDER BY t."createdAt" DESC
    `;

    return NextResponse.json({ success: true, data: targets });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const canManage =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canManage) {
      throw new ApiError(403, "Only workspace administrators can create revenue targets.");
    }

    const body = (await request.json().catch(() => ({}))) as {
      periodType?: TargetPeriod;
      value?: number | string;
      currency?: string;
      startDate?: string;
      endDate?: string;
      isActive?: boolean;
    };

    if (!body.startDate || !body.endDate) {
      throw new ApiError(400, "startDate and endDate are required.");
    }

    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new ApiError(400, "Invalid startDate or endDate.");
    }
    if (endDate < startDate) {
      throw new ApiError(400, "endDate must be on or after startDate.");
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(body.endDate.trim())) {
      endDate.setUTCHours(23, 59, 59, 999);
    }

    const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

    const target = await prisma.$transaction(async (tx) => {
      if (isActive) {
        await tx.revenueTarget.updateMany({
          where: { tenantId: ctx.tenantId, isActive: true },
          data: { isActive: false },
        });
      }

      return tx.revenueTarget.create({
        data: {
          tenantId: ctx.tenantId,
          periodType: body.periodType || "MONTHLY",
          value: Number(body.value || 0),
          currency: body.currency || "INR",
          startDate,
          endDate,
          isActive,
        },
      });
    });

    return NextResponse.json({ success: true, data: target }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
