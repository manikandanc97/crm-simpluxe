import { EventType, EventVisibility } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { formatDate } from "@/lib/server/crm/formatters";
import { decryptField, encryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const startDate = request.nextUrl.searchParams.get("startDate");
    const endDate = request.nextUrl.searchParams.get("endDate");

    const start = startDate ? new Date(startDate) : new Date();
    const end = endDate
      ? new Date(endDate)
      : new Date(new Date().setMonth(new Date().getMonth() + 1));

    const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 500);
    const takeLimit = Number.isFinite(rawLimit)
      ? Math.min(500, Math.max(1, Math.floor(rawLimit)))
      : 500;

    const [meetings, tasks] = await Promise.all([
      prisma.meeting.findMany({
        where: {
          tenantId: ctx.tenantId,
          startTime: { gte: start },
          endTime: { lte: end },
        },
        orderBy: { startTime: "asc" },
        take: takeLimit,
        select: {
          id: true,
          title: true,
          startTime: true,
          endTime: true,
          location: true,
          isOnline: true,
          status: true,
          type: true,
          visibility: true,
          ownerId: true,
          assignedTo: { select: { id: true, name: true } },
        },
      }),
      prisma.task.findMany({
        where: {
          tenantId: ctx.tenantId,
          dueDate: { gte: start, lte: end },
          deletedAt: null,
        },
        take: takeLimit,
        select: {
          id: true,
          title: true,
          dueDate: true,
          status: true,
          priority: true,
          assignedTo: { select: { id: true, name: true } },
        },
      }),
    ]);

    const mappedMeetings = meetings.map((m) => ({
      id: m.id,
      title: m.title,
      date: formatDate(m.startTime),
      startTime: m.startTime,
      endTime: m.endTime,
      location: decryptField(m.location) || "Virtual",
      isOnline: m.isOnline,
      status: m.status,
      type: m.type,
      isToday: false,
      attendees: m.assignedTo ? [m.assignedTo] : [],
      color: m.status === "CANCELLED" ? "#ef4444" : "#32bd87",
      isTask: false,
    }));

    const mappedTasks = tasks.map((t) => ({
      id: t.id,
      title: `Task Due: ${t.title}`,
      date: formatDate(t.dueDate || new Date()),
      startTime: t.dueDate,
      endTime: t.dueDate,
      location: "Task",
      isOnline: false,
      status: t.status,
      type: "TASK_DEADLINE",
      isToday: false,
      attendees: t.assignedTo ? [t.assignedTo] : [],
      color: t.status === "COMPLETED" ? "#10b981" : "#f59e0b",
      isTask: true,
    }));

    const combined = [...mappedMeetings, ...mappedTasks].sort(
      (a, b) =>
        (a.startTime ? new Date(a.startTime).getTime() : 0) -
        (b.startTime ? new Date(b.startTime).getTime() : 0)
    );

    return NextResponse.json({
      success: true,
      data: combined,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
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
      reminderAt?: string | null;
      visibility?: EventVisibility;
      leadId?: string | null;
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
    const reminderAt = body.reminderAt ? new Date(body.reminderAt) : null;
    if (reminderAt && isNaN(reminderAt.getTime())) {
      throw new ApiError(400, "Invalid reminderAt.");
    }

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
          reminderAt,
          visibility: body.visibility || EventVisibility.PRIVATE,
          leadId: body.leadId ?? null,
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

      if (body.leadId) {
        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            leadId: body.leadId,
            userId: ctx.user.id,
            action: body.isLog ? "Meeting Logged" : "Meeting Scheduled",
            description: `${body.isLog ? "Logged" : "Scheduled"} meeting: ${created.title}`,
          },
        });
      }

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
