import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EVENT_TYPE_LABELS: Record<string, string> = {
  MEETING: "Meeting",
  CALL: "Call",
  FOLLOW_UP: "Follow-up",
  HOLIDAY: "Holiday",
  LEAVE: "Leave",
  BIRTHDAY: "Birthday",
};

function resolveSafeTimeZone(candidate: unknown): string {
  if (typeof candidate === "string" && candidate.trim()) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: candidate.trim() });
      return candidate.trim();
    } catch {
      // Fallback to default timezone
    }
  }
  return "Asia/Kolkata";
}

function formatEventTime(date: Date, isAllDay: boolean, timeZone: string): string {
  if (isAllDay) {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone,
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  }
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/**
 * Checks the authenticated user's due calendar event and task reminders
 * inside their active workspace, inserting idempotent Notification rows
 * so Supabase Realtime delivers instant alerts (chime, toast, push).
 */
export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as {
      timeZone?: string;
    };
    const timeZone = resolveSafeTimeZone(body.timeZone);
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const user = await prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: { notificationPrefs: true },
    });

    const prefs =
      user?.notificationPrefs &&
      typeof user.notificationPrefs === "object" &&
      !Array.isArray(user.notificationPrefs)
        ? (user.notificationPrefs as Record<string, unknown>)
        : {};

    const meetingAlertsEnabled = prefs.meetingAlerts !== false;
    const taskRemindersEnabled = prefs.taskReminders !== false;

    const notificationsToCreate: Array<{
      tenantId: string;
      userId: string;
      title: string;
      message: string;
      type: string;
      dedupeSince: Date;
    }> = [];

    const [dueMeetings, dueTasks] = await Promise.all([
      meetingAlertsEnabled
        ? prisma.meeting.findMany({
            where: {
              tenantId: ctx.tenantId,
              status: "SCHEDULED",
              reminderAt: { lte: now },
              endTime: { gte: oneHourAgo },
              OR: [
                { assignedToId: ctx.user.id },
                { assignedToId: null, ownerId: ctx.user.id },
              ],
            },
            orderBy: { reminderAt: "asc" },
            take: 25,
            select: {
              id: true,
              title: true,
              type: true,
              startTime: true,
              isAllDay: true,
              reminderAt: true,
            },
          })
        : Promise.resolve([]),
      taskRemindersEnabled
        ? prisma.task.findMany({
            where: {
              tenantId: ctx.tenantId,
              assignedToId: ctx.user.id,
              deletedAt: null,
              status: { notIn: ["COMPLETED", "CANCELLED"] },
              reminderDate: { lte: now, gte: sevenDaysAgo },
            },
            orderBy: { reminderDate: "asc" },
            take: 25,
            select: {
              id: true,
              title: true,
              dueDate: true,
              reminderDate: true,
            },
          })
        : Promise.resolve([]),
    ]);

    for (const meeting of dueMeetings) {
      if (!meeting.reminderAt) continue;
      const typeLabel = EVENT_TYPE_LABELS[meeting.type] ?? "Event";
      const when = formatEventTime(meeting.startTime, meeting.isAllDay, timeZone);
      const minutesUntil = Math.round(
        (meeting.startTime.getTime() - now.getTime()) / 60000
      );

      let timingNote: string;
      if (meeting.isAllDay) {
        timingNote = `Scheduled for ${when}.`;
      } else if (minutesUntil > 1) {
        timingNote = `Starts in ${minutesUntil} min (${when}).`;
      } else if (minutesUntil >= -5) {
        timingNote = `Starting now (${when}).`;
      } else {
        timingNote = `Scheduled for ${when}.`;
      }

      notificationsToCreate.push({
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        title: `${typeLabel} Reminder: ${meeting.title}`,
        message: timingNote,
        type: "MEETING_REMINDER",
        dedupeSince: meeting.reminderAt,
      });
    }

    for (const task of dueTasks) {
      if (!task.reminderDate) continue;
      const dueLabel = task.dueDate
        ? `Due ${formatEventTime(task.dueDate, false, timeZone)}.`
        : "Reminder time reached.";

      notificationsToCreate.push({
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        title: `Task Reminder: ${task.title}`,
        message: dueLabel,
        type: "TASK_REMINDER",
        dedupeSince: task.reminderDate,
      });
    }

    let dispatched = 0;

    if (notificationsToCreate.length > 0) {
      const earliestDedupeSince = notificationsToCreate.reduce(
        (min, item) => (item.dedupeSince < min ? item.dedupeSince : min),
        notificationsToCreate[0].dedupeSince
      );
      const uniqueTitles = Array.from(
        new Set(notificationsToCreate.map((item) => item.title))
      );

      const existingRows = await prisma.notification.findMany({
        where: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          type: { in: ["MEETING_REMINDER", "TASK_REMINDER"] },
          title: { in: uniqueTitles },
          createdAt: { gte: earliestDedupeSince },
        },
        select: {
          type: true,
          title: true,
          message: true,
          createdAt: true,
        },
      });

      const pendingInserts = notificationsToCreate
        .filter(
          (item) =>
            !existingRows.some(
              (row) =>
                row.type === item.type &&
                row.title === item.title &&
                row.message === item.message &&
                row.createdAt >= item.dedupeSince
            )
        )
        .map((item) => ({
          tenantId: item.tenantId,
          userId: item.userId,
          title: item.title,
          message: item.message,
          type: item.type,
          isRead: false,
        }));

      if (pendingInserts.length > 0) {
        const created = await prisma.notification.createMany({
          data: pendingInserts,
        });
        dispatched = created.count;
      }
    }

    return NextResponse.json({
      success: true,
      data: { dispatched },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
