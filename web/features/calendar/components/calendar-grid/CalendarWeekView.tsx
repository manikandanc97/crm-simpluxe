"use client";

import { useMemo } from "react";
import {
  eachDayOfInterval,
  endOfWeek,
  format,
  isSameDay,
  isToday as isDateToday,
  startOfWeek,
} from "date-fns";
import { Plus } from "lucide-react";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";
import { cn } from "@/shared/lib/utils";
import { EVENT_CHIP_STYLES, formatEventTimeRange } from "./calendar-grid-styles";

export function CalendarWeekView({
  eventsByDate,
  currentDate,
  onEventClick,
  onDateSelect,
  onAddEvent,
}: {
  eventsByDate: Map<string, CalendarEventRecord[]>;
  currentDate: Date;
  onEventClick: (event: CalendarEventRecord) => void;
  onDateSelect?: (date: Date) => void;
  onAddEvent?: (date: Date) => void;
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
      <div className="min-w-190 flex-1 flex flex-col">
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

        <div className="grid grid-cols-7 flex-1 min-h-105">
          {weekDays.map((day) => {
            const dateKey = format(day, "yyyy-MM-dd");
            const dayEvents = eventsByDate.get(dateKey) ?? [];
            const isToday = isDateToday(day);
            return (
              <div
                key={dateKey}
                className={cn(
                  "group/col min-w-0 p-2 border-r border-border/50 last:border-r-0 space-y-2",
                  isToday && "bg-primary/[0.02]"
                )}
              >
                {dayEvents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center pt-6 gap-1.5">
                    <p className="crm-type-caption text-muted-foreground/50 text-center">
                      No events
                    </p>
                    {onAddEvent && (
                      <button
                        type="button"
                        onClick={() => {
                          onDateSelect?.(day);
                          onAddEvent(day);
                        }}
                        aria-label={`Add event on ${format(day, "MMMM d, yyyy")}`}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 crm-type-caption font-medium text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover/col:opacity-100 focus-visible:opacity-100"
                      >
                        <Plus className="size-3" />
                        Add
                      </button>
                    )}
                  </div>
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
