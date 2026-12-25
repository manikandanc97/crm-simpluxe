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

const updateCalendarEventSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(200).optional(),
  startTime: z.string().min(1).optional(),
  endTime: z.string().min(1).optional(),
  location: z.string().trim().max(500).nullable().optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  meetingNotes: z.string().trim().max(5000).nullable().optional(),
  isOnline: z.boolean().optional(),
  isAllDay: z.boolean().optional(),
  type: z.nativeEnum(EventType).optional(),
  status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional(),
  visibility: z.nativeEnum(EventVisibility).optional(),
  assignedToId: z.string().uuid().nullable().optional(),
  reminderAt: z.string().datetime().nullable().optional(),
  leadId: z.string().uuid().nullable().optional(),
  customerId: z.string().uuid().nullable().optional(),
  dealId: z.string().uuid().nullable().optional(),
  quotationId: z.string().uuid().nullable().optional(),
});

const eventSelect = {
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
} as const;

function serializeEvent(m: {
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

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    if (!id) {
      throw new ApiError(400, "Event ID is required.");
    }

    const meeting = await prisma.meeting.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: eventSelect,
    });

    if (!meeting) {
      throw new ApiError(404, "Event not found.");
    }

    return NextResponse.json({
      success: true,
      data: serializeEvent(meeting),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    if (!id) {
      throw new ApiError(400, "Event ID is required.");
    }

    const existing = await prisma.meeting.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        isAllDay: true,
        type: true,
        status: true,
        assignedToId: true,
        ownerId: true,
      },
    });

    if (!existing) {
      throw new ApiError(404, "Event not found.");
    }

    const raw = await request.json().catch(() => ({}));
    const parsed = updateCalendarEventSchema.safeParse(raw);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new ApiError(400, firstIssue?.message || "Invalid event update data.");
    }

    const body = parsed.data;
    const nextStart = body.startTime ? new Date(body.startTime) : existing.startTime;
    const nextEnd = body.endTime ? new Date(body.endTime) : existing.endTime;

    if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime())) {
      throw new ApiError(400, "Invalid start or end time.");
    }

    const nextIsAllDay = body.isAllDay ?? existing.isAllDay;
    const nextType = body.type ?? existing.type;
    const nextStatus = body.status ?? existing.status;
    const nextAssignedToId =
      body.assignedToId !== undefined ? body.assignedToId : existing.assignedToId;

    if (nextIsAllDay) {
      if (nextEnd.getTime() < nextStart.getTime()) {
        throw new ApiError(400, "End date must be on or after start date.");
      }
    } else if (nextEnd.getTime() <= nextStart.getTime()) {
      throw new ApiError(400, "End time must be after start time.");
    }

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

    const nextReminderAt =
      body.reminderAt === undefined
        ? undefined
        : body.reminderAt === null
          ? null
          : new Date(body.reminderAt);
    if (nextReminderAt instanceof Date && Number.isNaN(nextReminderAt.getTime())) {
      throw new ApiError(400, "Invalid reminder time.");
    }

    const duration = nextIsAllDay
      ? Math.max(1440, Math.round((nextEnd.getTime() - nextStart.getTime()) / 60000))
      : Math.max(1, Math.round((nextEnd.getTime() - nextStart.getTime()) / 60000));

    const shouldCheckConflict =
      !nextIsAllDay &&
      nextStatus !== "CANCELLED" &&
      Boolean(nextAssignedToId) &&
      !ALL_DAY_NON_BLOCKING_TYPES.has(nextType);

    const updated = await prisma.$transaction(async (tx) => {
      if (shouldCheckConflict) {
        const conflict = await tx.meeting.findFirst({
          where: {
            id: { not: existing.id },
            tenantId: ctx.tenantId,
            assignedToId: nextAssignedToId,
            isAllDay: false,
            status: { not: "CANCELLED" },
            type: { notIn: Array.from(ALL_DAY_NON_BLOCKING_TYPES) },
            startTime: { lt: nextEnd },
            endTime: { gt: nextStart },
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

      return tx.meeting.update({
        where: { id: existing.id },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.startTime !== undefined ? { startTime: nextStart } : {}),
          ...(body.endTime !== undefined ? { endTime: nextEnd } : {}),
          duration,
          ...(body.location !== undefined ? { location: encryptField(body.location) } : {}),
          ...(body.description !== undefined ? { description: encryptField(body.description) } : {}),
          ...(body.meetingNotes !== undefined ? { meetingNotes: encryptField(body.meetingNotes) } : {}),
          ...(body.isOnline !== undefined ? { isOnline: body.isOnline } : {}),
          ...(body.isAllDay !== undefined ? { isAllDay: body.isAllDay } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.status !== undefined
            ? {
                status: body.status,
                cancelledAt: body.status === "CANCELLED" ? new Date() : null,
              }
            : {}),
          ...(body.visibility !== undefined ? { visibility: body.visibility } : {}),
          ...(body.assignedToId !== undefined ? { assignedToId: body.assignedToId } : {}),
          ...(nextReminderAt !== undefined ? { reminderAt: nextReminderAt } : {}),
          ...(body.leadId !== undefined ? { leadId: body.leadId } : {}),
          ...(body.customerId !== undefined ? { customerId: body.customerId } : {}),
          ...(body.dealId !== undefined ? { dealId: body.dealId } : {}),
          ...(body.quotationId !== undefined ? { quotationId: body.quotationId } : {}),
        },
        select: eventSelect,
      });
    });

    return NextResponse.json({
      success: true,
      data: serializeEvent(updated),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    if (!id) {
      throw new ApiError(400, "Event ID is required.");
    }

    const existing = await prisma.meeting.findFirst({
      where: {
        id,
        tenantId: ctx.tenantId,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new ApiError(404, "Event not found.");
    }

    await prisma.meeting.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({
      success: true,
      data: { id: existing.id },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
