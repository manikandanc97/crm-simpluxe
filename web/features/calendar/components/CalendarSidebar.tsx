"use client";

import { format, isToday as isDateToday, isValid, parseISO } from "date-fns";
import { CheckSquare, Clock, Phone, Users } from "lucide-react";
import { Skeleton } from "@/shared/ui/skeleton";
import { Calendar } from "@/shared/ui/calendar";
import { cn } from "@/shared/lib/utils";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";
import { EVENT_DOT_STYLES } from "@/features/calendar/components/CalendarGrid";

interface Summary {
  meetings: number;
  calls: number;
  tasks: number;
}

interface CalendarSidebarProps {
  currentDate: Date;
  onDateSelect: (date: Date) => void;
  summary: Summary;
  isLoading?: boolean;
  hasError?: boolean;
  selectedDayEvents?: CalendarEventRecord[];
  onEventClick?: (event: CalendarEventRecord) => void;
}

export function CalendarSidebar({
  currentDate,
  onDateSelect,
  summary,
  isLoading = false,
  hasError = false,
  selectedDayEvents = [],
  onEventClick,
}: CalendarSidebarProps) {
  const isToday = isDateToday(currentDate);

  return (
    <aside className="hidden lg:flex w-65 xl:w-68 self-start lg:max-h-full lg:min-h-0 shrink-0 flex-col bg-card rounded-xl border border-border shadow-xs p-3.5 gap-3.5 overflow-hidden">
      {/* Mini Calendar */}
      <div className="shrink-0">
        <Calendar
          aria-label="Calendar date navigation"
          mode="single"
          required
          month={currentDate}
          onMonthChange={onDateSelect}
          selected={currentDate}
          onSelect={onDateSelect}
          className="w-full bg-transparent p-0 [--cell-size:--spacing(6.5)]"
          classNames={{
            root: "w-full",
            month: "flex w-full flex-col gap-2",
            week: "mt-0.5 flex w-full",
          }}
        />
      </div>

      {/* Today's Summary */}
      <div className="shrink-0 pt-3 border-t border-border/70">
        <p className="crm-type-overline text-muted-foreground mb-2">
          {"Today's Overview"}
        </p>
        <div className="space-y-1.5">
          {[
            { icon: Users, label: "Meetings", value: summary.meetings, rowBg: "bg-success/10", text: "text-success" },
            { icon: Phone, label: "Calls", value: summary.calls, rowBg: "bg-warning/15", text: "text-warning-foreground" },
            { icon: CheckSquare, label: "Tasks Due", value: summary.tasks, rowBg: "bg-info/10", text: "text-info" },
          ].map(({ icon: Icon, label, value, rowBg, text }) => (
            <div key={label} className={cn("flex items-center gap-2 rounded-lg px-2.5 py-1.5", rowBg)}>
              <Icon className={cn("w-3.5 h-3.5 shrink-0", text)} />
              <span className="crm-type-caption font-medium text-foreground flex-1">{label}</span>
              {isLoading ? <Skeleton className="h-3.5 w-5" /> : <span className={cn("text-sm font-semibold tabular-nums leading-none", text)}>{hasError ? "—" : value}</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Selected Day Agenda Preview — only this list scrolls if needed */}
      <div className="min-h-0 flex flex-col pt-3 border-t border-border/70">
        <div className="shrink-0 flex items-center justify-between mb-2">
          <p className="crm-type-overline text-muted-foreground">
            {isToday ? "Today's Agenda" : format(currentDate, "MMM d")}
          </p>
          <span className="crm-type-caption font-medium text-muted-foreground tabular-nums">
            {isLoading ? <Skeleton className="h-3 w-5" /> : hasError ? "—" : selectedDayEvents.length}
          </span>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : hasError ? null : selectedDayEvents.length === 0 ? (
          <p className="crm-type-caption text-muted-foreground/80 py-1">
            No events scheduled for this day.
          </p>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
            {selectedDayEvents.slice(0, 6).map((ev) => {
              const start = parseISO(ev.startTime);
              const timeLabel = ev.isAllDay
                ? "All day"
                : isValid(start)
                  ? format(start, "h:mm a")
                  : "";
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onEventClick?.(ev)}
                  className="group w-full flex items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className={cn(
                      "mt-1.5 size-2 rounded-full shrink-0",
                      EVENT_DOT_STYLES[ev.type] ?? EVENT_DOT_STYLES.MEETING
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-foreground truncate group-hover:text-primary transition-colors">
                      {ev.title}
                    </p>
                    {timeLabel && (
                      <p className="flex items-center gap-1 crm-type-caption text-muted-foreground tabular-nums">
                        <Clock className="size-2.5" />
                        {timeLabel}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
            {selectedDayEvents.length > 6 && (
              <p className="px-2 pt-0.5 crm-type-caption font-medium text-muted-foreground">
                +{selectedDayEvents.length - 6} more events
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
