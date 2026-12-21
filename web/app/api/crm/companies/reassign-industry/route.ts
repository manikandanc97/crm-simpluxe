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
      oldIndustry?: string;
      newIndustry?: string;
    };

    if (!body.oldIndustry || !body.newIndustry) {
      throw new ApiError(
        400,
        "Both oldIndustry and newIndustry are required."
      );
    }

    const result = await prisma.company.updateMany({
      where: {
        tenantId: ctx.tenantId,
        industry: body.oldIndustry,
        deletedAt: null,
      },
      data: { industry: body.newIndustry },
    });

    return NextResponse.json({
      success: true,
      data: { count: result.count },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
