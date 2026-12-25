"use client";

import { format, isSameDay, isToday as isDateToday, parseISO } from "date-fns";
import { CalendarDays, Clock, FilterX, Plus } from "lucide-react";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";
import { EmptyState } from "@/shared/components/EmptyState";
import { cn } from "@/shared/lib/utils";
import {
  EVENT_BADGE_STYLES,
  EVENT_DOT_STYLES,
  formatEventTimeRange,
} from "./calendar-grid-styles";

export function CalendarDayView({
  eventsByDate,
  currentDate,
  onEventClick,
  onClearFilters,
  onAddEvent,
}: {
  eventsByDate: Map<string, CalendarEventRecord[]>;
  currentDate: Date;
  onEventClick: (event: CalendarEventRecord) => void;
  onClearFilters?: () => void;
  onAddEvent?: (date: Date) => void;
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
              primaryAction={
                onAddEvent
                  ? {
                      label: "New Event",
                      icon: Plus,
                      onClick: () => onAddEvent(currentDate),
                    }
                  : undefined
              }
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

export function CalendarAgendaView({
  eventsCount,
  eventsByDate,
  onEventClick,
  onClearFilters,
}: {
  eventsCount: number;
  eventsByDate: Map<string, CalendarEventRecord[]>;
  onEventClick: (event: CalendarEventRecord) => void;
  onClearFilters?: () => void;
}) {
  if (eventsCount === 0) {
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
}
