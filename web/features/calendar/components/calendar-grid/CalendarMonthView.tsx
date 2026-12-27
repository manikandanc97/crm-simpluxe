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
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { Plus } from "lucide-react";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";
import { cn } from "@/shared/lib/utils";
import {
  EVENT_CHIP_STYLES,
  formatEventTimeShort,
  WEEKDAY_LABELS,
} from "./calendar-grid-styles";

export function CalendarMonthView({
  eventsByDate,
  currentDate,
  onEventClick,
  onDateSelect,
  onViewChange,
  onAddEvent,
}: {
  eventsByDate: Map<string, CalendarEventRecord[]>;
  currentDate: Date;
  onEventClick: (event: CalendarEventRecord) => void;
  onDateSelect?: (date: Date) => void;
  onViewChange?: (view: "month" | "week" | "day" | "agenda") => void;
  onAddEvent?: (date: Date) => void;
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
      <div className="min-w-170 min-h-full flex-1 flex flex-col">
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
                  isToday && "bg-primary/4",
                  isSelected && !isToday && "ring-1 ring-inset ring-primary/35 bg-primary/[0.02]"
                )}
              >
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
                  <div className="flex items-center gap-1">
                    {onAddEvent && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDateSelect?.(day);
                          onAddEvent(day);
                        }}
                        aria-label={`Add event on ${format(day, "MMMM d, yyyy")}`}
                        className="inline-flex size-5 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover/cell:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Plus className="size-3" />
                      </button>
                    )}
                    {dayEvents.length > 0 && inMonth && (
                      <span className="hidden xl:inline-flex text-[10px] font-medium text-muted-foreground/70 tabular-nums">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>
                </div>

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
                          "w-full min-w-0 flex items-center gap-1 rounded-md border border-l-2 px-1.5 py-0.5 text-left crm-type-caption leading-4 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
                      className="w-full rounded-md px-1.5 py-0.5 text-left crm-type-caption font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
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
