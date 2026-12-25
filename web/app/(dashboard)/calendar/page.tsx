"use client";

import { PageEmptyState } from "@/shared/components/EmptyState";
import { CalendarDays, Plus } from "lucide-react";
import { CRMPageHeader } from "@/shared/components/crm/CRMPageHeader";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import React, { useState, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  startOfDay,
  endOfDay,
  differenceInCalendarWeeks,
  addMonths,
  addDays,
  subDays,
} from "date-fns";
import { CalendarHeader } from "@/features/calendar/components/CalendarHeader";
import { CalendarSidebar } from "@/features/calendar/components/CalendarSidebar";
import { CalendarGrid, isEventOnDay } from "@/features/calendar/components/CalendarGrid";
import { CalendarFilterBar, CalendarFilters } from "@/features/calendar/components/CalendarFilterBar";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { toast } from "sonner";
import { CalendarGridSkeleton } from "@/features/calendar/components/CalendarSkeleton";
import {
  extractCalendarApiError,
  useCalendarEvents,
  useDeleteCalendarEvent,
  type CalendarEventRecord,
} from "@/features/calendar/hooks/use-calendar-events";

const EventModal = dynamic(
  () => import("@/features/calendar/components/EventModal").then((m) => ({ default: m.EventModal })),
  { ssr: false }
);

const EventFormModal = dynamic(
  () => import("@/features/calendar/components/EventFormModal").then((m) => ({ default: m.EventFormModal })),
  { ssr: false }
);

const allTimeStart = "0001-01-01T00:00:00.000Z";
const allTimeEnd = "9999-12-31T23:59:59.999Z";

const defaultFilters: CalendarFilters = { meetings: true, calls: true, tasks: true, leaves: true };

type ViewType = "month" | "week" | "day" | "agenda";

export default function CalendarPage() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<ViewType>("month");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventRecord | null>(null);
  const [hasOpenedEventModal, setHasOpenedEventModal] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [hasOpenedFormModal, setHasOpenedFormModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEventRecord | null>(null);
  const [formDefaultDate, setFormDefaultDate] = useState<Date | undefined>(undefined);

  const [filters, setFilters] = useState<CalendarFilters>(defaultFilters);
  const [searchQuery, setSearchQuery] = useState("");

  if (selectedEvent && !hasOpenedEventModal) {
    setHasOpenedEventModal(true);
  }
  if (isFormOpen && !hasOpenedFormModal) {
    setHasOpenedFormModal(true);
  }

  const openCreateModal = useCallback(
    (date?: Date) => {
      setEditingEvent(null);
      setFormDefaultDate(date ?? currentDate);
      setHasOpenedFormModal(true);
      setIsFormOpen(true);
    },
    [currentDate]
  );

  const openEditModal = useCallback((event: CalendarEventRecord) => {
    if (event.source !== "meeting") return;
    setSelectedEvent(null);
    setEditingEvent(event);
    setHasOpenedFormModal(true);
    setIsFormOpen(true);
  }, []);

  const { startIso, endIso } = useMemo(() => {
    let start: Date, end: Date;
    if (view === "month") {
      start = startOfDay(startOfWeek(startOfMonth(currentDate)));
      end = endOfDay(endOfWeek(endOfMonth(currentDate)));
    } else if (view === "agenda") {
      start = startOfDay(currentDate);
      end = endOfDay(addMonths(currentDate, 3));
    } else if (view === "week") {
      start = startOfDay(startOfWeek(currentDate));
      end = endOfDay(endOfWeek(currentDate));
    } else {
      start = startOfDay(subDays(currentDate, 1));
      end = endOfDay(addDays(currentDate, 1));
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
    return events.filter((e) => {
      if (e.type === "MEETING" && !filters.meetings) return false;
      if ((e.type === "CALL" || e.type === "FOLLOW_UP") && !filters.calls) return false;
      if (e.type === "TASK" && !filters.tasks) return false;
      if ((e.type === "HOLIDAY" || e.type === "LEAVE" || e.type === "BIRTHDAY") && !filters.leaves) return false;
      if (q) {
        const haystack = [
          e.title,
          e.description,
          e.location,
          e.assignedTo?.name,
          e.relatedLead?.name,
          e.relatedLead?.company,
          e.relatedCustomer?.name,
          e.relatedCustomer?.company,
          e.relatedDeal?.title,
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
    return filteredEvents
      .filter((e) => isEventOnDay(e, currentDate))
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [filteredEvents, currentDate]);

  const filterCounts = useMemo(
    () => ({
      meetings: events.filter((e) => e.type === "MEETING").length,
      calls: events.filter((e) => e.type === "CALL" || e.type === "FOLLOW_UP").length,
      tasks: events.filter((e) => e.type === "TASK").length,
      leaves: events.filter((e) => e.type === "HOLIDAY" || e.type === "LEAVE" || e.type === "BIRTHDAY").length,
    }),
    [events]
  );

  const summary = useMemo(() => {
    const now = new Date();
    return {
      meetings: events.filter((e) => e.type === "MEETING" && isEventOnDay(e, now)).length,
      calls: events.filter((e) => (e.type === "CALL" || e.type === "FOLLOW_UP") && isEventOnDay(e, now)).length,
      tasks: events.filter((e) => e.type === "TASK" && isEventOnDay(e, now)).length,
      total: events.length,
    };
  }, [events]);

  const handleDelete = async (id: string) => {
    try {
      await deleteEvent(id);
      toast.success("Event deleted");
      setSelectedEvent(null);
    } catch (error) {
      toast.error(extractCalendarApiError(error, "Failed to delete event."));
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
          description="Schedule meetings, calls, follow-ups, holidays, or leave to get started."
          primaryAction={{
            label: "New Event",
            icon: Plus,
            onClick: () => openCreateModal(currentDate),
          }}
        />
        {hasOpenedFormModal && (
          <EventFormModal
            open={isFormOpen}
            onOpenChange={setIsFormOpen}
            defaultDate={formDefaultDate}
            event={editingEvent}
          />
        )}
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
        onNewEvent={() => openCreateModal(currentDate)}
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
            onFilterChange={(key, val) => setFilters((prev) => ({ ...prev, [key]: val }))}
            counts={isLoadingEvents || isPlaceholderData ? undefined : filterCounts}
          />

          {isError && !events.length ? (
            <PageErrorState title="Could not load calendar events" onRetry={() => void refetch()} />
          ) : needsAvailability && availability.isLoadingError ? (
            <PageErrorState title="Could not check calendar history" onRetry={() => void availability.refetch()} />
          ) : isLoadingView ? (
            <CalendarGridSkeleton
              view={view}
              weeks={differenceInCalendarWeeks(endOfMonth(currentDate), startOfMonth(currentDate)) + 1}
            />
          ) : (
            <CalendarGrid
              events={filteredEvents}
              currentDate={currentDate}
              view={view}
              onEventClick={setSelectedEvent}
              onDateSelect={setCurrentDate}
              onViewChange={(v) => setView(v)}
              onAddEvent={openCreateModal}
              onClearFilters={
                Object.values(filters).some((enabled) => !enabled) || searchQuery.trim().length > 0
                  ? () => {
                      setFilters(defaultFilters);
                      setSearchQuery("");
                    }
                  : undefined
              }
            />
          )}
        </div>
      </div>

      {hasOpenedEventModal && (
        <EventModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onEdit={openEditModal}
          onDelete={handleDelete}
        />
      )}

      {hasOpenedFormModal && (
        <EventFormModal
          open={isFormOpen}
          onOpenChange={setIsFormOpen}
          defaultDate={formDefaultDate}
          event={editingEvent}
        />
      )}
    </CRMPageContainer>
  );
}
