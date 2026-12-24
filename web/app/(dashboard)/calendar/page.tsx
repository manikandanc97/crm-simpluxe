"use client";

import { PageEmptyState } from "@/shared/components/EmptyState";
import { CalendarDays } from "lucide-react";
import { CRMPageHeader } from "@/shared/components/crm/CRMPageHeader";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import React, { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { startOfMonth, endOfMonth, startOfWeek, endOfWeek, differenceInCalendarWeeks, addMonths, addDays, subDays } from "date-fns";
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
import { CalendarGridSkeleton } from "@/features/calendar/components/CalendarSkeleton";
import {
  useCalendarEvents,
  useDeleteCalendarEvent,
  type CalendarEventRecord,
} from "@/features/calendar/hooks/use-calendar-events";

const allTimeStart = "0001-01-01T00:00:00.000Z";
const allTimeEnd = "9999-12-31T23:59:59.999Z";

const defaultFilters: CalendarFilters = { meetings: true, calls: true, tasks: true, leaves: true };

type ViewType = "month" | "week" | "day" | "agenda";

export default function CalendarPage() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<ViewType>("month");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventRecord | null>(null);
  const [hasOpenedEventModal, setHasOpenedEventModal] = useState(false);
  const [filters, setFilters] = useState<CalendarFilters>(defaultFilters);
  const [searchQuery, setSearchQuery] = useState("");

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

  const { data = [], isPending, isSuccess, isPlaceholderData, isError, refetch } = useCalendarEvents(startIso, endIso);
  const events = data;
  const needsAvailability = isSuccess && !isPlaceholderData && events.length === 0;
  const availability = useCalendarEvents(allTimeStart, allTimeEnd, needsAvailability);
  const isEmpty = needsAvailability && availability.isSuccess && availability.data.length === 0;
  const { mutateAsync: deleteEvent } = useDeleteCalendarEvent();

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter(e => {
      if (e.type === "MEETING" && !filters.meetings) return false;
      if ((e.type === "CALL" || e.type === "FOLLOW_UP") && !filters.calls) return false;
      if (e.type === "TASK" && !filters.tasks) return false;
      if ((e.type === "HOLIDAY" || e.type === "LEAVE" || e.type === "BIRTHDAY") && !filters.leaves) return false;
      if (q) {
        const haystack = [
          e.title,
          e.description,
          e.relatedLead?.name,
          e.relatedLead?.company,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [events, filters, searchQuery]);

  const selectedDayEvents = useMemo(() => {
    const selectedKey = currentDate.toDateString();
    return filteredEvents
      .filter((e) => new Date(e.startTime).toDateString() === selectedKey)
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [filteredEvents, currentDate]);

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

  const isLoadingEvents = isPending || (needsAvailability && availability.isPending);
  const isLoadingView = isLoadingEvents || (isPlaceholderData && filteredEvents.length === 0);

  if (isEmpty) {
    return (
      <CRMPageContainer fillContent>
        <CRMPageHeader title="Calendar" description="View scheduled meetings, calls, and tasks." icon={CalendarDays} />
        <PageEmptyState
          icon={CalendarDays}
          title="No calendar events yet"
          description="Scheduled meetings, calls, and tasks with due dates will appear here."
        />
      </CRMPageContainer>
    );
  }

  return (
    <CRMPageContainer fullHeight>
      {/* ── HEADER ── */}
      <CalendarHeader
        currentDate={currentDate}
        view={view}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onViewChange={setView}
        onDateChange={setCurrentDate}
        onNewEvent={() => toast.info("Event creation coming soon!")}
      />

      {/* ── MAIN: Sidebar + Grid ── */}
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row gap-5 items-stretch">
        <CalendarSidebar
          currentDate={currentDate}
          onDateSelect={setCurrentDate}
          summary={summary}
          isLoading={isLoadingEvents || isPlaceholderData}
          hasError={isError && !events.length}
          selectedDayEvents={selectedDayEvents}
          onEventClick={setSelectedEvent}
        />

        <div className="flex flex-1 flex-col min-w-0 min-h-0 w-full gap-3.5">
          <CalendarFilterBar
            filters={filters}
            onFilterChange={(key, val) => setFilters(prev => ({ ...prev, [key]: val }))}
            counts={isLoadingEvents || isPlaceholderData ? undefined : filterCounts}
          />

          {isError && !events.length ? (
            <PageErrorState title="Could not load calendar events" onRetry={() => void refetch()} />
          ) : needsAvailability && availability.isLoadingError ? (
            <PageErrorState title="Could not check calendar history" onRetry={() => void availability.refetch()} />
          ) : isLoadingView ? (
            <CalendarGridSkeleton view={view} weeks={differenceInCalendarWeeks(endOfMonth(currentDate), startOfMonth(currentDate)) + 1} />
          ) : (
            <CalendarGrid
              events={filteredEvents}
              currentDate={currentDate}
              view={view}
              onEventClick={setSelectedEvent}
              onDateSelect={setCurrentDate}
              onViewChange={(v) => setView(v)}
              onClearFilters={Object.values(filters).some((enabled) => !enabled) || searchQuery.trim().length > 0
                ? () => {
                    setFilters(defaultFilters);
                    setSearchQuery("");
                  }
                : undefined}
            />
          )}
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
