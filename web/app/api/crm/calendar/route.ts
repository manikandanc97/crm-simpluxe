import { EventType, EventVisibility } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField, encryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALL_DAY_NON_BLOCKING_TYPES = new Set<EventType>([
  EventType.HOLIDAY,
  EventType.LEAVE,
  EventType.BIRTHDAY,
]);

const createCalendarEventSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(200),
  startTime: z.string().min(1, "Start time is required."),
  endTime: z.string().min(1, "End time is required."),
  location: z.string().trim().max(500).nullable().optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  meetingNotes: z.string().trim().max(5000).nullable().optional(),
  isOnline: z.boolean().optional().default(false),
  isAllDay: z.boolean().optional().default(false),
  type: z.nativeEnum(EventType).optional().default(EventType.MEETING),
  status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional().default("SCHEDULED"),
  visibility: z.nativeEnum(EventVisibility).optional().default(EventVisibility.PRIVATE),
  assignedToId: z.string().uuid().nullable().optional(),
  reminderAt: z.string().datetime().nullable().optional(),
  leadId: z.string().uuid().nullable().optional(),
  customerId: z.string().uuid().nullable().optional(),
  dealId: z.string().uuid().nullable().optional(),
  quotationId: z.string().uuid().nullable().optional(),
});

function parseDateParam(value: string | null, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, "Invalid date query parameter.");
  }
  return parsed;
}

function serializeMeetingEvent(m: {
  id: string;
  title: string;
  startTime: Date;
  endTime: Date;
  location: string | null;
  description: string | null;
  meetingNotes: string | null;
  isOnline: boolean;
  isAllDay: boolean;
  status: string;
  type: EventType;
  duration: number;
  visibility: EventVisibility;
  ownerId: string | null;
  assignedToId: string | null;
  reminderAt: Date | null;
  leadId: string | null;
  customerId: string | null;
  dealId: string | null;
  quotationId: string | null;
  assignedTo: { id: string; name: string } | null;
  lead: { id: string; name: string; company: string } | null;
  customer: { id: string; name: string; company: string } | null;
  deal: { id: string; name: string } | null;
}) {
  return {
    id: m.id,
    title: m.title,
    startTime: m.startTime.toISOString(),
    endTime: m.endTime.toISOString(),
    location: decryptField(m.location),
    description: decryptField(m.description),
    meetingNotes: decryptField(m.meetingNotes),
    isOnline: m.isOnline,
    isAllDay: m.isAllDay,
    status: m.status,
    type: m.type,
    duration: m.duration,
    visibility: m.visibility,
    ownerId: m.ownerId,
    assignedToId: m.assignedToId,
    reminderAt: m.reminderAt ? m.reminderAt.toISOString() : null,
    leadId: m.leadId,
    customerId: m.customerId,
    dealId: m.dealId,
    quotationId: m.quotationId,
    assignedTo: m.assignedTo,
    relatedLead: m.lead
      ? {
          id: m.lead.id,
          name: decryptField(m.lead.name) || "",
          company: decryptField(m.lead.company) || "",
        }
      : null,
    relatedCustomer: m.customer
      ? {
          id: m.customer.id,
          name: decryptField(m.customer.name) || "",
          company: decryptField(m.customer.company) || "",
        }
      : null,
    relatedDeal: m.deal ? { id: m.deal.id, title: m.deal.name } : null,
    source: "meeting" as const,
  };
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

    if (end.getTime() < start.getTime()) {
      throw new ApiError(400, "End date must be on or after start date.");
    }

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
          meetingNotes: true,
          isOnline: true,
          isAllDay: true,
          status: true,
          type: true,
          duration: true,
          visibility: true,
          ownerId: true,
          assignedToId: true,
          reminderAt: true,
          leadId: true,
          customerId: true,
          dealId: true,
          quotationId: true,
          assignedTo: { select: { id: true, name: true } },
          lead: { select: { id: true, name: true, company: true } },
          customer: { select: { id: true, name: true, company: true } },
          deal: { select: { id: true, name: true } },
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
          reminderDate: true,
          status: true,
          assignedTo: { select: { id: true, name: true } },
          relatedLead: { select: { id: true, name: true, company: true } },
          relatedCustomer: { select: { id: true, name: true, company: true } },
          relatedDeal: { select: { id: true, name: true } },
        },
      }),
    ]);

    const meetingEvents = meetings.map(serializeMeetingEvent);

    const taskEvents = tasks
      .filter((t): t is typeof t & { dueDate: Date } => t.dueDate !== null)
      .map((t) => ({
        id: t.id,
        title: t.title,
        startTime: t.dueDate.toISOString(),
        endTime: t.dueDate.toISOString(),
        location: null,
        description: decryptField(t.description),
        meetingNotes: null,
        isOnline: false,
        isAllDay: true,
        status: t.status,
        type: "TASK" as const,
        duration: 0,
        visibility: EventVisibility.PRIVATE,
        ownerId: null,
        assignedToId: t.assignedTo?.id ?? null,
        reminderAt: t.reminderDate ? t.reminderDate.toISOString() : null,
        leadId: t.relatedLead?.id ?? null,
        customerId: t.relatedCustomer?.id ?? null,
        dealId: t.relatedDeal?.id ?? null,
        quotationId: null,
        assignedTo: t.assignedTo,
        relatedLead: t.relatedLead
          ? {
              id: t.relatedLead.id,
              name: decryptField(t.relatedLead.name) || "",
              company: decryptField(t.relatedLead.company) || "",
            }
          : null,
        relatedCustomer: t.relatedCustomer
          ? {
              id: t.relatedCustomer.id,
              name: decryptField(t.relatedCustomer.name) || "",
              company: decryptField(t.relatedCustomer.company) || "",
            }
          : null,
        relatedDeal: t.relatedDeal ? { id: t.relatedDeal.id, title: t.relatedDeal.name } : null,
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

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const raw = await request.json().catch(() => ({}));
    const parsed = createCalendarEventSchema.safeParse(raw);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new ApiError(400, firstIssue?.message || "Invalid event data.");
    }

    const body = parsed.data;
    const start = new Date(body.startTime);
    const end = new Date(body.endTime);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new ApiError(400, "Invalid start or end time.");
    }

    if (body.isAllDay) {
      if (end.getTime() < start.getTime()) {
        throw new ApiError(400, "End date must be on or after start date.");
      }
    } else if (end.getTime() <= start.getTime()) {
      throw new ApiError(400, "End time must be after start time.");
    }

    const ownerId = ctx.user.id;
    const assignedToId = body.assignedToId || ctx.user.id;
    const reminderAt = body.reminderAt ? new Date(body.reminderAt) : null;
    if (reminderAt && Number.isNaN(reminderAt.getTime())) {
      throw new ApiError(400, "Invalid reminder time.");
    }
    const duration = body.isAllDay
      ? Math.max(1440, Math.round((end.getTime() - start.getTime()) / 60000))
      : Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000));

    // Verify optional tenant-scoped references
    if (body.assignedToId) {
      const member = await prisma.tenantUser.findFirst({
        where: { tenantId: ctx.tenantId, userId: body.assignedToId, status: "ACTIVE" },
        select: { id: true },
      });
      if (!member) {
        throw new ApiError(400, "Selected assignee is not an active member of this workspace.");
      }
    }
    if (body.leadId) {
      const lead = await prisma.lead.findFirst({
        where: { id: body.leadId, tenantId: ctx.tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!lead) throw new ApiError(400, "Selected lead not found.");
    }
    if (body.customerId) {
      const customer = await prisma.customer.findFirst({
        where: { id: body.customerId, tenantId: ctx.tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!customer) throw new ApiError(400, "Selected customer not found.");
    }
    if (body.dealId) {
      const deal = await prisma.deal.findFirst({
        where: { id: body.dealId, tenantId: ctx.tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!deal) throw new ApiError(400, "Selected deal not found.");
    }

    const shouldCheckConflict =
      !body.isAllDay &&
      body.status !== "CANCELLED" &&
      !ALL_DAY_NON_BLOCKING_TYPES.has(body.type);

    const created = await prisma.$transaction(async (tx) => {
      if (shouldCheckConflict) {
        const conflict = await tx.meeting.findFirst({
          where: {
            tenantId: ctx.tenantId,
            assignedToId,
            isAllDay: false,
            status: { not: "CANCELLED" },
            type: { notIn: Array.from(ALL_DAY_NON_BLOCKING_TYPES) },
            startTime: { lt: end },
            endTime: { gt: start },
          },
          select: { id: true, title: true },
        });
        if (conflict) {
          throw new ApiError(
            409,
            `Scheduling conflict with "${conflict.title}". Please choose a different time.`
          );
        }
      }

      const meeting = await tx.meeting.create({
        data: {
          tenantId: ctx.tenantId,
          title: body.title,
          startTime: start,
          endTime: end,
          location: encryptField(body.location ?? null),
          description: encryptField(body.description ?? null),
          meetingNotes: encryptField(body.meetingNotes ?? null),
          isOnline: Boolean(body.isOnline),
          isAllDay: Boolean(body.isAllDay),
          type: body.type,
          status: body.status,
          duration,
          visibility: body.visibility,
          ownerId,
          assignedToId,
          reminderAt,
          leadId: body.leadId ?? null,
          customerId: body.customerId ?? null,
          dealId: body.dealId ?? null,
          quotationId: body.quotationId ?? null,
        },
        select: {
          id: true,
          title: true,
          startTime: true,
          endTime: true,
          location: true,
          description: true,
          meetingNotes: true,
          isOnline: true,
          isAllDay: true,
          status: true,
          type: true,
          duration: true,
          visibility: true,
          ownerId: true,
          assignedToId: true,
          reminderAt: true,
          leadId: true,
          customerId: true,
          dealId: true,
          quotationId: true,
          assignedTo: { select: { id: true, name: true } },
          lead: { select: { id: true, name: true, company: true } },
          customer: { select: { id: true, name: true, company: true } },
          deal: { select: { id: true, name: true } },
        },
      });

      if (body.leadId || body.dealId) {
        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            leadId: body.leadId ?? null,
            dealId: body.dealId ?? null,
            userId: ctx.user.id,
            action: body.status === "COMPLETED" ? "Event Logged" : "Event Scheduled",
            description: `${body.status === "COMPLETED" ? "Logged" : "Scheduled"} ${body.type.toLowerCase().replace("_", " ")}: ${meeting.title}`,
          },
        });
      }

      return meeting;
    });

    return NextResponse.json(
      {
        success: true,
        data: serializeMeetingEvent(created),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
