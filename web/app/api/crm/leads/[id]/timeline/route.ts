import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: leadId } = await context.params;

    const events = await prisma.timelineEvent.findMany({
      where: { tenantId: ctx.tenantId, leadId },
      include: {
        user: { select: { name: true, email: true, id: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return NextResponse.json({
      success: true,
      data: events,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: leadId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      description?: string;
    };

    if (!body.action || !body.action.trim()) {
      throw new ApiError(400, "Timeline event action is required.");
    }

    const event = await prisma.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        leadId,
        userId: ctx.user.id,
        action: body.action.trim(),
        description: body.description || "",
      },
    });

    return NextResponse.json({
      success: true,
      data: event,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
