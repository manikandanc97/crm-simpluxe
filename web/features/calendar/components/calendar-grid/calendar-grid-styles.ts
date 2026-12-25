import {
  eachDayOfInterval,
  format,
  isSameDay,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";

export const EVENT_CHIP_STYLES: Record<string, string> = {
  MEETING:
    "bg-success/10 border-success/20 border-l-success text-success hover:bg-success/15",
  CALL:
    "bg-warning/12 border-warning/25 border-l-warning text-warning-foreground hover:bg-warning/20",
  FOLLOW_UP:
    "bg-warning/12 border-warning/25 border-l-warning text-warning-foreground hover:bg-warning/20",
  TASK:
    "bg-info/10 border-info/20 border-l-info text-info hover:bg-info/15",
  HOLIDAY:
    "bg-destructive/10 border-destructive/20 border-l-destructive text-destructive hover:bg-destructive/15",
  LEAVE:
    "bg-destructive/10 border-destructive/20 border-l-destructive text-destructive hover:bg-destructive/15",
  BIRTHDAY:
    "bg-accent border-primary/20 border-l-primary text-accent-foreground hover:bg-accent/80",
};

export const EVENT_BADGE_STYLES: Record<string, string> = {
  MEETING: "bg-success/10 border-success/25 text-success",
  CALL: "bg-warning/15 border-warning/30 text-warning-foreground",
  FOLLOW_UP: "bg-warning/15 border-warning/30 text-warning-foreground",
  TASK: "bg-info/10 border-info/25 text-info",
  HOLIDAY: "bg-destructive/10 border-destructive/25 text-destructive",
  LEAVE: "bg-destructive/10 border-destructive/25 text-destructive",
  BIRTHDAY: "bg-accent border-primary/20 text-accent-foreground",
};

export const EVENT_DOT_STYLES: Record<string, string> = {
  MEETING: "bg-success",
  CALL: "bg-warning",
  FOLLOW_UP: "bg-warning",
  TASK: "bg-info",
  HOLIDAY: "bg-destructive",
  LEAVE: "bg-destructive",
  BIRTHDAY: "bg-primary",
};

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function isEventOnDay(event: CalendarEventRecord, targetDate: Date): boolean {
  const start = parseISO(event.startTime);
  if (!isValid(start)) return false;
  const end = parseISO(event.endTime);
  const targetDay = startOfDay(targetDate).getTime();
  const startDay = startOfDay(start).getTime();
  if (!isValid(end) || end.getTime() < start.getTime()) {
    return targetDay === startDay;
  }
  const endDay = startOfDay(end).getTime();
  return targetDay >= startDay && targetDay <= endDay;
}

export function groupEventsByDate(events: CalendarEventRecord[]) {
  const map = new Map<string, CalendarEventRecord[]>();
  const sorted = [...events].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

  for (const event of sorted) {
    const start = parseISO(event.startTime);
    if (!isValid(start)) continue;
    const end = parseISO(event.endTime);
    const startDay = startOfDay(start);
    const endDay = isValid(end) && end.getTime() >= start.getTime() ? startOfDay(end) : startDay;

    // Guard against unexpectedly huge spans (e.g., corrupted dates)
    const maxSpanDays = 62;
    const rawDays = eachDayOfInterval({ start: startDay, end: endDay });
    const days = rawDays.length > maxSpanDays ? rawDays.slice(0, maxSpanDays) : rawDays;

    for (const day of days) {
      const key = format(day, "yyyy-MM-dd");
      const bucket = map.get(key);
      if (bucket) bucket.push(event);
      else map.set(key, [event]);
    }
  }

  return map;
}

export function formatEventTimeShort(event: CalendarEventRecord) {
  if (event.isAllDay) return null;
  const start = parseISO(event.startTime);
  if (!isValid(start)) return null;
  return format(start, "HH:mm");
}

export function formatEventTimeRange(event: CalendarEventRecord) {
  if (event.isAllDay) {
    const start = parseISO(event.startTime);
    const end = parseISO(event.endTime);
    if (isValid(start) && isValid(end) && !isSameDay(start, end)) {
      return `${format(start, "MMM d")} – ${format(end, "MMM d")}`;
    }
    return "All Day";
  }
  const start = parseISO(event.startTime);
  const end = parseISO(event.endTime);
  if (!isValid(start)) return "";
  if (!isValid(end)) return format(start, "h:mm a");
  if (!isSameDay(start, end)) {
    return `${format(start, "MMM d, h:mm a")} – ${format(end, "MMM d, h:mm a")}`;
  }
  return `${format(start, "h:mm a")} – ${format(end, "h:mm a")}`;
}
