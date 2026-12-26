import { format, isValid, parseISO, startOfDay } from "date-fns";
import { z } from "zod";
import type {
  CalendarEventRecord,
  CalendarEventType,
} from "@/features/calendar/hooks/use-calendar-events";

export type EditableEventType = Exclude<CalendarEventType, "TASK">;

export const EVENT_TYPE_OPTIONS: { value: EditableEventType; label: string }[] = [
  { value: "MEETING", label: "Meeting" },
  { value: "CALL", label: "Call" },
  { value: "FOLLOW_UP", label: "Follow-up" },
  { value: "HOLIDAY", label: "Holiday" },
  { value: "LEAVE", label: "Leave" },
  { value: "BIRTHDAY", label: "Birthday" },
];

export const STATUS_OPTIONS: {
  value: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  label: string;
}[] = [
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const REMINDER_OPTIONS: { value: string; label: string }[] = [
  { value: "none", label: "No reminder" },
  { value: "0", label: "At time of event" },
  { value: "10", label: "10 minutes before" },
  { value: "15", label: "15 minutes before" },
  { value: "30", label: "30 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

export function parseTime24(value?: string): {
  hour12: number;
  minute: string;
  period: "AM" | "PM";
} {
  const [hStr, mStr] = (value || "10:00").split(":");
  const h24 = Number.parseInt(hStr || "10", 10);
  const m = Number.parseInt(mStr || "0", 10);
  const safeH24 = Number.isFinite(h24) ? Math.min(23, Math.max(0, h24)) : 10;
  const safeM = Number.isFinite(m) ? Math.min(59, Math.max(0, m)) : 0;
  const period: "AM" | "PM" = safeH24 >= 12 ? "PM" : "AM";
  const hour12 = safeH24 % 12 === 0 ? 12 : safeH24 % 12;
  return { hour12, minute: String(safeM).padStart(2, "0"), period };
}

export function toTime24(
  hour12: number,
  minute: string,
  period: "AM" | "PM"
): string {
  let h24 = hour12 % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

export function formatTimeOptionLabel(value: string): string {
  const { hour12, minute, period } = parseTime24(value);
  return `${hour12}:${minute} ${period}`;
}

export function addMinutesToTime(value: string, minutesToAdd: number): string {
  const [hStr, mStr] = value.split(":");
  const total =
    Number.parseInt(hStr || "0", 10) * 60 +
    Number.parseInt(mStr || "0", 10) +
    minutesToAdd;
  const clamped = Math.min(23 * 60 + 59, Math.max(0, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function deriveReminderOffset(
  startTime: Date,
  reminderAt?: string | null
): string {
  if (!reminderAt) return "none";
  const parsedReminder = parseISO(reminderAt);
  if (!isValid(parsedReminder)) return "none";
  const diffMinutes = Math.round(
    (startTime.getTime() - parsedReminder.getTime()) / 60000
  );
  const exact = REMINDER_OPTIONS.find(
    (opt) => opt.value !== "none" && Number(opt.value) === diffMinutes
  );
  return exact ? exact.value : "10";
}

export function computeReminderIso(
  startDate: Date,
  reminderOffset: string
): string | null {
  if (!reminderOffset || reminderOffset === "none") return null;
  const minutes = Number.parseInt(reminderOffset, 10);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return new Date(startDate.getTime() - minutes * 60_000).toISOString();
}

export const eventFormSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    type: z.enum(["MEETING", "CALL", "FOLLOW_UP", "HOLIDAY", "LEAVE", "BIRTHDAY"]),
    status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]),
    isAllDay: z.boolean(),
    startDate: z.date(),
    endDate: z.date(),
    startTime: z.string(),
    endTime: z.string(),
    reminderOffset: z.string(),
    location: z.string().max(500).optional(),
    notes: z.string().max(5000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.isAllDay) {
      if (startOfDay(data.endDate) < startOfDay(data.startDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "End date must be on or after start date",
          path: ["endDate"],
        });
      }
      return;
    }

    if (!data.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Start time is required",
        path: ["startTime"],
      });
    }
    if (!data.endTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time is required",
        path: ["endTime"],
      });
    }
    if (data.startTime && data.endTime && data.endTime <= data.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time must be after start time",
        path: ["endTime"],
      });
    }
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;

function getDefaultTimeRange(baseDate: Date) {
  const now = new Date();
  const isToday = baseDate.toDateString() === now.toDateString();
  let startHour = 10;
  if (isToday) {
    startHour = Math.min(22, Math.max(9, now.getHours() + 1));
  }
  const endHour = Math.min(23, startHour + 1);
  return {
    startTime: `${String(startHour).padStart(2, "0")}:00`,
    endTime: `${String(endHour).padStart(2, "0")}:00`,
  };
}

export function combineDateAndTime(date: Date, time: string): Date {
  const [hoursStr, minutesStr] = time.split(":");
  const hours = Number.parseInt(hoursStr || "0", 10);
  const minutes = Number.parseInt(minutesStr || "0", 10);
  const combined = new Date(date);
  combined.setHours(
    Number.isFinite(hours) ? hours : 0,
    Number.isFinite(minutes) ? minutes : 0,
    0,
    0
  );
  return combined;
}

function normalizeEditableType(type?: CalendarEventType): EditableEventType {
  if (!type || type === "TASK") return "MEETING";
  return type;
}

function normalizeStatus(
  status?: string
): "SCHEDULED" | "COMPLETED" | "CANCELLED" {
  if (status === "COMPLETED" || status === "CANCELLED") return status;
  return "SCHEDULED";
}

export function looksLikeUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

export function buildInitialValues(
  event?: CalendarEventRecord | null,
  defaultDate?: Date
): EventFormValues {
  if (event && event.source === "meeting") {
    const parsedStart = parseISO(event.startTime);
    const parsedEnd = parseISO(event.endTime);
    const safeStart = isValid(parsedStart) ? parsedStart : new Date();
    const safeEnd = isValid(parsedEnd) ? parsedEnd : safeStart;
    return {
      title: event.title ?? "",
      type: normalizeEditableType(event.type),
      status: normalizeStatus(event.status),
      isAllDay: Boolean(event.isAllDay),
      startDate: safeStart,
      endDate: safeEnd,
      startTime: format(safeStart, "HH:mm"),
      endTime: format(safeEnd, "HH:mm"),
      reminderOffset: deriveReminderOffset(safeStart, event.reminderAt),
      location: event.location ?? "",
      notes: event.description ?? "",
    };
  }

  const base = defaultDate ? new Date(defaultDate) : new Date();
  const defaults = getDefaultTimeRange(base);
  return {
    title: "",
    type: "MEETING",
    status: "SCHEDULED",
    isAllDay: false,
    startDate: base,
    endDate: base,
    startTime: defaults.startTime,
    endTime: defaults.endTime,
    reminderOffset: "10",
    location: "",
    notes: "",
  };
}
