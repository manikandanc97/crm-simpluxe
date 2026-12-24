"use client";

import { useMemo } from "react";
import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday as isDateToday,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { CalendarDays, Clock, FilterX } from "lucide-react";
import { EmptyState } from "@/shared/components/EmptyState";
import { cn } from "@/shared/lib/utils";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";

interface CalendarGridProps {
  events: CalendarEventRecord[];
  currentDate: Date;
  view: "month" | "week" | "day" | "agenda";
  onEventClick: (event: CalendarEventRecord) => void;
  onDateSelect?: (date: Date) => void;
  onViewChange?: (view: "month" | "week" | "day" | "agenda") => void;
  onClearFilters?: () => void;
}

export const EVENT_CHIP_STYLES: Record<string, string> = {
  MEETING:
    "bg-success/10 border-success/20 border-l-success text-success hover:bg-success/15",
  CALL:
    "bg-warning/12 border-warning/25 border-l-warning text-warning-foreground hover:bg-warning/20",
  TASK:
    "bg-info/10 border-info/20 border-l-info text-info hover:bg-info/15",
  FOLLOW_UP:
    "bg-primary/10 border-primary/20 border-l-primary text-primary hover:bg-primary/15",
  HOLIDAY:
    "bg-destructive/10 border-destructive/20 border-l-destructive text-destructive hover:bg-destructive/15",
  LEAVE:
    "bg-muted border-border border-l-muted-foreground/60 text-muted-foreground hover:bg-muted/80",
  BIRTHDAY:
    "bg-accent border-primary/20 border-l-primary text-accent-foreground hover:bg-accent/80",
};

export const EVENT_BADGE_STYLES: Record<string, string> = {
  MEETING: "bg-success/10 border-success/25 text-success",
  CALL: "bg-warning/15 border-warning/30 text-warning-foreground",
  TASK: "bg-info/10 border-info/25 text-info",
  FOLLOW_UP: "bg-primary/10 border-primary/25 text-primary",
  HOLIDAY: "bg-destructive/10 border-destructive/25 text-destructive",
  LEAVE: "bg-muted border-border text-muted-foreground",
  BIRTHDAY: "bg-accent border-primary/20 text-accent-foreground",
};

export const EVENT_DOT_STYLES: Record<string, string> = {
  MEETING: "bg-success",
  CALL: "bg-warning",
  TASK: "bg-info",
  FOLLOW_UP: "bg-primary",
  HOLIDAY: "bg-destructive",
  LEAVE: "bg-muted-foreground/60",
  BIRTHDAY: "bg-primary",
};

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function groupEventsByDate(events: CalendarEventRecord[]) {
  const map = new Map<string, CalendarEventRecord[]>();
  const sorted = [...events].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );
  for (const event of sorted) {
    const start = parseISO(event.startTime);
    if (!isValid(start)) continue;
    const key = format(start, "yyyy-MM-dd");
    const bucket = map.get(key);
    if (bucket) bucket.push(event);
    else map.set(key, [event]);
  }
  return map;
}

function formatEventTimeShort(event: CalendarEventRecord) {
  if (event.isAllDay) return null;
  const start = parseISO(event.startTime);
  if (!isValid(start)) return null;
  return format(start, "HH:mm");
}

function formatEventTimeRange(event: CalendarEventRecord) {
  if (event.isAllDay) return "All Day";
  const start = parseISO(event.startTime);
  const end = parseISO(event.endTime);
  if (!isValid(start)) return "";
  if (!isValid(end)) return format(start, "h:mm a");
  return `${format(start, "h:mm a")} – ${format(end, "h:mm a")}`;
}

function CalendarMonthView({
  eventsByDate,
  currentDate,
  onEventClick,
  onDateSelect,
  onViewChange,
}: {
  eventsByDate: Map<string, CalendarEventRecord[]>;
  currentDate: Date;
  onEventClick: (event: CalendarEventRecord) => void;
  onDateSelect?: (date: Date) => void;
  onViewChange?: (view: "month" | "week" | "day" | "agenda") => void;
}) {
  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentDate));
    const end = endOfWeek(endOfMonth(currentDate));
    return eachDayOfInterval({ start, end });
  }, [currentDate]);

  return (
    <div
      className="flex-1 min-h-0 overflow-auto flex flex-col"
      role="region"
      aria-label="Monthly schedule"
      tabIndex={0}
    >
      <div className="min-w-[680px] min-h-full flex-1 flex flex-col">
        {/* Sticky weekday header */}
        <div className="sticky top-0 z-10 shrink-0 grid grid-cols-7 border-b border-border bg-muted/95 backdrop-blur-xs">
          {WEEKDAY_LABELS.map((label, idx) => (
            <div
              key={label}
              className={cn(
                "px-2.5 py-2.5 text-center crm-type-overline text-muted-foreground border-r border-border/50 last:border-r-0",
                (idx === 0 || idx === 6) && "text-muted-foreground/75"
              )}
            >
              {label}
            </div>
          ))}
        </div>

        {/* Days grid — stretches evenly on tall screens, scrolls smoothly on short screens */}
        <div className="flex-1 grid grid-cols-7 auto-rows-[minmax(100px,1fr)]">
          {days.map((day, idx) => {
            const dateKey = format(day, "yyyy-MM-dd");
            const dayEvents = eventsByDate.get(dateKey) ?? [];
            const inMonth = isSameMonth(day, currentDate);
            const isToday = isDateToday(day);
            const isSelected = isSameDay(day, currentDate);
            const isWeekend = day.getDay() === 0 || day.getDay() === 6;
            const isLastCol = idx % 7 === 6;
            const isLastRow = idx >= days.length - 7;
            const hiddenCount = Math.max(0, dayEvents.length - 3);

            return (
              <div
                key={dateKey}
                onClick={() => onDateSelect?.(day)}
                aria-current={isToday ? "date" : undefined}
                data-selected={isSelected ? "true" : undefined}
                className={cn(
                  "min-w-0 overflow-hidden p-1.5 sm:p-2 transition-colors cursor-pointer group/cell",
                  !isLastCol && "border-r border-border/50",
                  !isLastRow && "border-b border-border/50",
                  !inMonth && "bg-muted/25",
                  inMonth && isWeekend && "bg-muted/15",
                  inMonth && !isWeekend && "bg-card hover:bg-muted/20",
                  isToday && "bg-primary/[0.04]",
                  isSelected && !isToday && "ring-1 ring-inset ring-primary/35 bg-primary/[0.02]"
                )}
              >
                {/* Date number */}
                <div className="flex items-center justify-between mb-1.5 px-0.5">
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums transition-colors",
                      isToday
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : isSelected
                          ? "bg-primary/15 text-primary font-semibold"
                          : inMonth
                            ? "text-foreground group-hover/cell:bg-muted"
                            : "text-muted-foreground/60"
                    )}
                  >
                    {format(day, "d")}
                  </span>
                  {dayEvents.length > 0 && inMonth && (
                    <span className="hidden xl:inline-flex text-[10px] font-medium text-muted-foreground/70 tabular-nums">
                      {dayEvents.length}
                    </span>
                  )}
                </div>

                {/* Event pills */}
                <div className="space-y-1 min-w-0">
                  {dayEvents.slice(0, 3).map((event) => {
                    const timeText = formatEventTimeShort(event);
                    return (
                      <button
                        key={event.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEventClick(event);
                        }}
                        title={`${timeText ? `${timeText} · ` : ""}${event.title}`}
                        className={cn(
                          "w-full min-w-0 flex items-center gap-1 rounded-md border border-l-2 px-1.5 py-0.5 text-left text-[11px] leading-4 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          EVENT_CHIP_STYLES[event.type] ?? EVENT_CHIP_STYLES.MEETING
                        )}
                      >
                        {timeText && (
                          <span className="shrink-0 font-normal opacity-80 tabular-nums">
                            {timeText}
                          </span>
                        )}
                        <span className="truncate min-w-0 flex-1">{event.title}</span>
                      </button>
                    );
                  })}

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDateSelect?.(day);
                        onViewChange?.("day");
                      }}
                      className="w-full rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                      +{hiddenCount} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CalendarWeekView({
  eventsByDate,
  currentDate,
  onEventClick,
  onDateSelect,
}: {
  eventsByDate: Map<string, CalendarEventRecord[]>;
  currentDate: Date;
  onEventClick: (event: CalendarEventRecord) => void;
  onDateSelect?: (date: Date) => void;
}) {
  const weekDays = useMemo(() => {
    const start = startOfWeek(currentDate);
    const end = endOfWeek(currentDate);
    return eachDayOfInterval({ start, end });
  }, [currentDate]);

  return (
    <div
      className="flex-1 min-h-0 overflow-auto flex flex-col"
      role="region"
      aria-label="Weekly schedule"
      tabIndex={0}
    >
      <div className="min-w-[760px] flex-1 flex flex-col">
        {/* Sticky week header */}
        <div className="sticky top-0 z-10 grid grid-cols-7 border-b border-border bg-muted/95 backdrop-blur-xs">
          {weekDays.map((day) => {
            const isToday = isDateToday(day);
            const isSelected = isSameDay(day, currentDate);
            return (
              <button
                key={format(day, "yyyy-MM-dd")}
                type="button"
                onClick={() => onDateSelect?.(day)}
                className={cn(
                  "flex flex-col items-center gap-1 py-3 border-r border-border/50 last:border-r-0 transition-colors hover:bg-muted/60",
                  isToday && "bg-primary/[0.05]"
                )}
              >
                <span className="crm-type-overline text-muted-foreground">
                  {format(day, "EEE")}
                </span>
                <span
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
                    isToday
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : isSelected
                        ? "bg-primary/15 text-primary"
                        : "text-foreground"
                  )}
                >
                  {format(day, "d")}
                </span>
              </button>
            );
          })}
        </div>

        {/* Week columns */}
        <div className="grid grid-cols-7 flex-1 min-h-[420px]">
          {weekDays.map((day) => {
            const dateKey = format(day, "yyyy-MM-dd");
            const dayEvents = eventsByDate.get(dateKey) ?? [];
            const isToday = isDateToday(day);
            return (
              <div
                key={dateKey}
                className={cn(
                  "min-w-0 p-2 border-r border-border/50 last:border-r-0 space-y-2",
                  isToday && "bg-primary/[0.02]"
                )}
              >
                {dayEvents.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground/50 text-center pt-6">
                    No events
                  </p>
                ) : (
                  dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onEventClick(ev)}
                      className={cn(
                        "w-full min-w-0 rounded-lg border border-l-[3px] p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        EVENT_CHIP_STYLES[ev.type] ?? EVENT_CHIP_STYLES.MEETING
                      )}
                    >
                      <p className="text-[10px] font-medium opacity-80 tabular-nums mb-0.5">
                        {formatEventTimeRange(ev)}
                      </p>
                      <p className="text-xs font-semibold leading-snug line-clamp-2">
                        {ev.title}
                      </p>
                      {ev.relatedLead?.company && (
                        <p className="text-[10px] opacity-75 truncate mt-1">
                          {ev.relatedLead.company}
                        </p>
                      )}
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CalendarDayView({
  eventsByDate,
  currentDate,
  onEventClick,
  onClearFilters,
}: {
  eventsByDate: Map<string, CalendarEventRecord[]>;
  currentDate: Date;
  onEventClick: (event: CalendarEventRecord) => void;
  onClearFilters?: () => void;
}) {
  const dateKey = format(currentDate, "yyyy-MM-dd");
  const dayEvents = eventsByDate.get(dateKey) ?? [];
  const isToday = isDateToday(currentDate);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/30">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex size-10 items-center justify-center rounded-xl text-base font-bold tabular-nums",
              isToday
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-card border border-border text-foreground"
            )}
          >
            {format(currentDate, "d")}
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground leading-tight">
              {format(currentDate, "EEEE, MMMM d, yyyy")}
            </p>
            <p className="crm-type-caption text-muted-foreground">
              {dayEvents.length === 0
                ? "No events scheduled"
                : `${dayEvents.length} ${dayEvents.length === 1 ? "event" : "events"} scheduled`}
            </p>
          </div>
        </div>
        {isToday && (
          <span className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary crm-type-overline">
            Today
          </span>
        )}
      </div>

      {dayEvents.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-8">
          {onClearFilters ? (
            <EmptyState
              variant="filter"
              title="No matching events on this day"
              primaryAction={{
                label: "Clear filters",
                icon: FilterX,
                onClick: onClearFilters,
                variant: "outline",
              }}
            />
          ) : (
            <EmptyState
              icon={CalendarDays}
              title="Clear schedule"
              description="No meetings, calls, or tasks scheduled for this date."
            />
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
          {dayEvents.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => onEventClick(ev)}
              className="group w-full flex items-start gap-4 rounded-xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="w-28 shrink-0 pt-0.5">
                <p className="text-xs font-medium text-muted-foreground tabular-nums">
                  {formatEventTimeRange(ev)}
                </p>
              </div>
              <div
                className={cn(
                  "mt-1.5 size-2.5 shrink-0 rounded-full",
                  EVENT_DOT_STYLES[ev.type] ?? EVENT_DOT_STYLES.MEETING
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-md crm-type-overline border",
                      EVENT_BADGE_STYLES[ev.type] ?? EVENT_BADGE_STYLES.MEETING
                    )}
                  >
                    {ev.type.replace("_", " ")}
                  </span>
                </div>
                <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                  {ev.title}
                </p>
                {ev.relatedLead && (
                  <p className="crm-type-caption text-muted-foreground mt-0.5 truncate">
                    {ev.relatedLead.name}
                    {ev.relatedLead.company ? ` · ${ev.relatedLead.company}` : ""}
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CalendarGrid({
  events,
  currentDate,
  view,
  onEventClick,
  onDateSelect,
  onViewChange,
  onClearFilters,
}: CalendarGridProps) {
  const eventsByDate = useMemo(() => groupEventsByDate(events), [events]);

  const renderAgendaView = () => {
    if (events.length === 0) {
      return onClearFilters ? (
        <EmptyState
          variant="filter"
          title="No events match these filters"
          primaryAction={{
            label: "Clear filters",
            icon: FilterX,
            onClick: onClearFilters,
            variant: "outline",
          }}
        />
      ) : (
        <EmptyState icon={CalendarDays} title="No events in this period" />
      );
    }

    return (
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-5 py-6 space-y-6">
          {Array.from(eventsByDate.entries()).map(([dateStr, dayEvents]) => {
            const date = parseISO(dateStr);
            const isToday = isSameDay(date, new Date());
            return (
              <div key={dateStr} className="flex gap-5">
                {/* Date stamp */}
                <div className="w-14 shrink-0 text-right pt-0.5">
                  <p
                    className={cn(
                      "text-xl font-bold leading-none tabular-nums",
                      isToday ? "text-primary" : "text-foreground"
                    )}
                  >
                    {format(date, "d")}
                  </p>
                  <p
                    className={cn(
                      "crm-type-overline mt-1",
                      isToday ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {format(date, "EEE")}
                  </p>
                  {isToday && (
                    <span className="mt-1.5 inline-block px-1.5 py-0.5 bg-primary/10 border border-primary/20 text-primary crm-type-overline rounded-md">
                      Today
                    </span>
                  )}
                </div>

                {/* Timeline events */}
                <div className="flex-1 min-w-0 space-y-2.5 relative">
                  <div className="absolute left-[-12px] top-1 bottom-1 w-px bg-border" />
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onEventClick(ev)}
                      className="group relative block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
                    >
                      <div
                        className={cn(
                          "absolute -left-[17px] top-4 size-2.5 rounded-full border-2 border-card",
                          EVENT_DOT_STYLES[ev.type] ?? EVENT_DOT_STYLES.MEETING
                        )}
                      />
                      <div className="bg-card border border-border rounded-xl p-3.5 transition-colors group-hover:border-primary/40 group-hover:bg-muted/20">
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-md crm-type-overline border",
                              EVENT_BADGE_STYLES[ev.type] ?? EVENT_BADGE_STYLES.MEETING
                            )}
                          >
                            {ev.type.replace("_", " ")}
                          </span>
                          <span className="flex items-center gap-1 crm-type-caption text-muted-foreground tabular-nums">
                            <Clock className="size-3" />
                            {formatEventTimeRange(ev)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">
                          {ev.title}
                        </p>
                        {ev.relatedLead && (
                          <p className="crm-type-caption text-muted-foreground mt-1 truncate">
                            {ev.relatedLead.name}
                            {ev.relatedLead.company ? ` · ${ev.relatedLead.company}` : ""}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-card rounded-xl border border-border shadow-xs">
      {view === "month" && (
        <CalendarMonthView
          eventsByDate={eventsByDate}
          currentDate={currentDate}
          onEventClick={onEventClick}
          onDateSelect={onDateSelect}
          onViewChange={onViewChange}
        />
      )}
      {view === "week" && (
        <CalendarWeekView
          eventsByDate={eventsByDate}
          currentDate={currentDate}
          onEventClick={onEventClick}
          onDateSelect={onDateSelect}
        />
      )}
      {view === "day" && (
        <CalendarDayView
          eventsByDate={eventsByDate}
          currentDate={currentDate}
          onEventClick={onEventClick}
          onClearFilters={onClearFilters}
        />
      )}
      {view === "agenda" && renderAgendaView()}
    </div>
  );
}
