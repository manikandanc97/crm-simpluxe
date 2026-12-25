"use client";

import { useMemo } from "react";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";
import {
  EVENT_BADGE_STYLES,
  EVENT_CHIP_STYLES,
  EVENT_DOT_STYLES,
  groupEventsByDate,
} from "./calendar-grid/calendar-grid-styles";
import {
  CalendarAgendaView,
  CalendarDayView,
} from "./calendar-grid/CalendarDayAndAgendaViews";
import { CalendarMonthView } from "./calendar-grid/CalendarMonthView";
import { CalendarWeekView } from "./calendar-grid/CalendarWeekView";

export { EVENT_BADGE_STYLES, EVENT_CHIP_STYLES, EVENT_DOT_STYLES };

interface CalendarGridProps {
  events: CalendarEventRecord[];
  currentDate: Date;
  view: "month" | "week" | "day" | "agenda";
  onEventClick: (event: CalendarEventRecord) => void;
  onDateSelect?: (date: Date) => void;
  onViewChange?: (view: "month" | "week" | "day" | "agenda") => void;
  onClearFilters?: () => void;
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
      {view === "agenda" && (
        <CalendarAgendaView
          eventsCount={events.length}
          eventsByDate={eventsByDate}
          onEventClick={onEventClick}
          onClearFilters={onClearFilters}
        />
      )}
    </div>
  );
}
