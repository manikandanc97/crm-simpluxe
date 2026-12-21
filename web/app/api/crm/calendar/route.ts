import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDateParam(value: string | null, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, "Invalid date query parameter.");
  }
  return parsed;
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const searchParams = request.nextUrl.searchParams;

    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const defaultEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const start = parseDateParam(
      searchParams.get("start") ?? searchParams.get("startDate"),
      defaultStart
    );
    const end = parseDateParam(
      searchParams.get("end") ?? searchParams.get("endDate"),
      defaultEnd
    );

    const [meetings, tasks] = await Promise.all([
      prisma.meeting.findMany({
        where: {
          tenantId: ctx.tenantId,
          startTime: { lte: end },
          endTime: { gte: start },
        },
        orderBy: { startTime: "asc" },
        take: 500,
        select: {
          id: true,
          title: true,
          startTime: true,
          endTime: true,
          location: true,
          description: true,
          isOnline: true,
          isAllDay: true,
          status: true,
          type: true,
          assignedTo: { select: { id: true, name: true } },
          lead: { select: { id: true, name: true, company: true } },
        },
      }),
      prisma.task.findMany({
        where: {
          tenantId: ctx.tenantId,
          dueDate: { gte: start, lte: end },
          deletedAt: null,
        },
        orderBy: { dueDate: "asc" },
        take: 500,
        select: {
          id: true,
          title: true,
          description: true,
          dueDate: true,
          status: true,
          assignedTo: { select: { id: true, name: true } },
          relatedLead: { select: { id: true, name: true, company: true } },
        },
      }),
    ]);

    const meetingEvents = meetings.map((m) => ({
      id: m.id,
      title: m.title,
      startTime: m.startTime.toISOString(),
      endTime: m.endTime.toISOString(),
      location: decryptField(m.location),
      description: decryptField(m.description),
      isOnline: m.isOnline,
      isAllDay: m.isAllDay,
      status: m.status,
      type: m.type,
      assignedTo: m.assignedTo,
      relatedLead: m.lead
        ? {
            id: m.lead.id,
            name: decryptField(m.lead.name) || "",
            company: decryptField(m.lead.company) || "",
          }
        : null,
      source: "meeting" as const,
    }));

    const taskEvents = tasks
      .filter((t): t is typeof t & { dueDate: Date } => t.dueDate !== null)
      .map((t) => ({
        id: t.id,
        title: t.title,
        startTime: t.dueDate.toISOString(),
        endTime: t.dueDate.toISOString(),
        location: null,
        description: decryptField(t.description),
        isOnline: false,
        isAllDay: true,
        status: t.status,
        type: "TASK" as const,
        assignedTo: t.assignedTo,
        relatedLead: t.relatedLead
          ? {
              id: t.relatedLead.id,
              name: decryptField(t.relatedLead.name) || "",
              company: decryptField(t.relatedLead.company) || "",
            }
          : null,
        source: "task" as const,
      }));

    const combined = [...meetingEvents, ...taskEvents].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );

    return NextResponse.json({
      success: true,
      data: combined,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
