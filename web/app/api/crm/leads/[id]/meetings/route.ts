import { EventType, EventVisibility } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField, encryptField } from "@/lib/server/encryption";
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

    const meetings = await prisma.meeting.findMany({
      where: { tenantId: ctx.tenantId, leadId },
      include: {
        assignedTo: { select: { name: true, email: true, id: true } },
      },
      orderBy: { startTime: "desc" },
      take: 200,
    });

    return NextResponse.json({
      success: true,
      data: meetings.map((m) => ({
        ...m,
        location: decryptField(m.location),
        description: decryptField(m.description),
        meetingNotes: decryptField(m.meetingNotes),
      })),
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
      title?: string;
      startTime?: string;
      endTime?: string;
      location?: string | null;
      isOnline?: boolean;
      type?: EventType;
      description?: string | null;
      isAllDay?: boolean;
      assignedToId?: string;
      ownerId?: string;
      visibility?: EventVisibility;
      customerId?: string | null;
      quotationId?: string | null;
      dealId?: string | null;
      status?: string;
      duration?: number;
      meetingNotes?: string | null;
      isLog?: boolean;
    };

    if (!body.title || !body.startTime || !body.endTime) {
      throw new ApiError(400, "title, startTime, and endTime are required.");
    }

    const start = new Date(body.startTime);
    const end = new Date(body.endTime);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new ApiError(400, "Invalid startTime or endTime.");
    }

    const ownerId = body.ownerId || ctx.user.id;
    const assignedToId = body.assignedToId || ctx.user.id;

    const meeting = await prisma.$transaction(async (tx) => {
      const conflict = await tx.meeting.findFirst({
        where: {
          tenantId: ctx.tenantId,
          ownerId,
          status: { not: "CANCELLED" },
          OR: [
            { startTime: { lt: end, gte: start } },
            { endTime: { gt: start, lte: end } },
            { startTime: { lte: start }, endTime: { gte: end } },
          ],
        },
        select: { id: true },
      });

      if (conflict) {
        throw new ApiError(
          409,
          "Scheduling conflict detected for the owner."
        );
      }

      const created = await tx.meeting.create({
        data: {
          tenantId: ctx.tenantId,
          title: body.title!,
          startTime: start,
          endTime: end,
          location: encryptField(body.location ?? null),
          isOnline: Boolean(body.isOnline),
          type: body.type || EventType.MEETING,
          description: encryptField(body.description ?? null),
          isAllDay: Boolean(body.isAllDay),
          assignedToId,
          ownerId,
          visibility: body.visibility || EventVisibility.PRIVATE,
          leadId,
          customerId: body.customerId ?? null,
          quotationId: body.quotationId ?? null,
          dealId: body.dealId ?? null,
          status: body.isLog ? "COMPLETED" : body.status || "SCHEDULED",
          duration: body.duration || 30,
          meetingNotes: encryptField(body.meetingNotes ?? null),
        },
        include: {
          assignedTo: { select: { name: true, email: true, id: true } },
        },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          leadId,
          userId: ctx.user.id,
          action: body.isLog ? "Meeting Logged" : "Meeting Scheduled",
          description: `${body.isLog ? "Logged" : "Scheduled"} meeting: ${created.title}`,
        },
      });

      return {
        ...created,
        location: decryptField(created.location),
        description: decryptField(created.description),
        meetingNotes: decryptField(created.meetingNotes),
      };
    });

    return NextResponse.json({
      success: true,
      data: meeting,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
