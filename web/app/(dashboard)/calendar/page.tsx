"use client";

import React, { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { startOfMonth, endOfMonth, startOfWeek, endOfWeek, addMonths, addDays, subDays } from "date-fns";
import { CalendarHeader } from "@/features/calendar/components/CalendarHeader";
import { CalendarSidebar } from "@/features/calendar/components/CalendarSidebar";
import { CalendarGrid } from "@/features/calendar/components/CalendarGrid";
import { CalendarFilterBar, CalendarFilters } from "@/features/calendar/components/CalendarFilterBar";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";

const EventModal = dynamic(
  () => import("@/features/calendar/components/EventModal").then((m) => ({ default: m.EventModal })),
  { ssr: false }
);
import { toast } from "sonner";
import { CalendarSkeleton } from "@/features/calendar/components/CalendarSkeleton";
import {
  useCalendarEvents,
  useDeleteCalendarEvent,
  type CalendarEventRecord,
} from "@/features/calendar/hooks/use-calendar-events";

type ViewType = "month" | "week" | "day" | "agenda";

export default function CalendarPage() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<ViewType>("month");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventRecord | null>(null);
  const [hasOpenedEventModal, setHasOpenedEventModal] = useState(false);
  const [filters, setFilters] = useState<CalendarFilters>({ meetings: true, calls: true, tasks: true, leaves: true });

  if (selectedEvent && !hasOpenedEventModal) {
    setHasOpenedEventModal(true);
  }

  const { startIso, endIso } = useMemo(() => {
    let start: Date, end: Date;
    if (view === "month") {
      start = startOfWeek(startOfMonth(currentDate));
      end = endOfWeek(endOfMonth(currentDate));
    } else if (view === "agenda") {
      start = currentDate;
      end = addMonths(currentDate, 3);
    } else {
      start = subDays(currentDate, 7);
      end = addDays(currentDate, 30);
    }
    return { startIso: start.toISOString(), endIso: end.toISOString() };
  }, [currentDate, view]);

  const { data: events = [], isLoading: loading } = useCalendarEvents(startIso, endIso);
  const { mutateAsync: deleteEvent } = useDeleteCalendarEvent();

  const filteredEvents = useMemo(() => {
    return events.filter(e => {
      if (e.type === "MEETING" && !filters.meetings) return false;
      if ((e.type === "CALL" || e.type === "FOLLOW_UP") && !filters.calls) return false;
      if (e.type === "TASK" && !filters.tasks) return false;
      if ((e.type === "HOLIDAY" || e.type === "LEAVE" || e.type === "BIRTHDAY") && !filters.leaves) return false;
      return true;
    });
  }, [events, filters]);

  const filterCounts = useMemo(() => ({
    meetings: events.filter(e => e.type === "MEETING").length,
    calls: events.filter(e => e.type === "CALL" || e.type === "FOLLOW_UP").length,
    tasks: events.filter(e => e.type === "TASK").length,
    leaves: events.filter(e => e.type === "HOLIDAY" || e.type === "LEAVE" || e.type === "BIRTHDAY").length,
  }), [events]);

  const today = new Date().toDateString();
  const summary = useMemo(() => ({
    meetings: events.filter(e => e.type === "MEETING" && new Date(e.startTime).toDateString() === today).length,
    calls: events.filter(e => (e.type === "CALL" || e.type === "FOLLOW_UP") && new Date(e.startTime).toDateString() === today).length,
    tasks: events.filter(e => e.type === "TASK" && new Date(e.startTime).toDateString() === today).length,
    total: events.length,
  }), [events, today]);

  const handleDelete = async (id: string) => {
    try {
      await deleteEvent(id);
      toast.success("Event deleted");
      setSelectedEvent(null);
    } catch {
      toast.error("Failed to delete event.");
    }
  };

  if (loading && events.length === 0) {
    return <CalendarSkeleton />;
  }

  return (
    <CRMPageContainer>
      {/* ── HEADER ── */}
      <CalendarHeader
        currentDate={currentDate}
        view={view}
        onViewChange={setView}
        onDateChange={setCurrentDate}
        onNewEvent={() => toast.info("Event creation coming soon!")}
      />

      {/* ── MAIN: Sidebar + Grid ── */}
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
        <CalendarSidebar
          currentDate={currentDate}
          onDateSelect={setCurrentDate}
          summary={summary}
        />

        <div className="flex-1 min-w-0 w-full space-y-4">
          <CalendarFilterBar
            filters={filters}
            onFilterChange={(key, val) => setFilters(prev => ({ ...prev, [key]: val }))}
            counts={filterCounts}
          />

          <CalendarGrid
            events={filteredEvents}
            currentDate={currentDate}
            view={view}
            onEventClick={setSelectedEvent}
            onViewChange={(v) => setView(v)}
            onNewEvent={() => toast.info("Event creation coming soon!")}
          />
        </div>
      </div>
      {hasOpenedEventModal && (
        <EventModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onEdit={() => toast.info("Event edit coming soon!")}
          onDelete={handleDelete}
        />
      )}
    </CRMPageContainer>
  );
}
