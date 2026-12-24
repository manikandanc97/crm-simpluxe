"use client";

import { createContext, useContext } from "react";
import { format, isSameDay, isValid, parseISO } from "date-fns";
import type { DayProps } from "react-day-picker";
import { FilterX, CalendarDays, Clock } from "lucide-react";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { Calendar } from "@/shared/ui/calendar";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";

interface CalendarGridProps {
  events: CalendarEventRecord[];
  currentDate: Date;
  view: "month" | "week" | "day" | "agenda";
  onEventClick: (event: CalendarEventRecord) => void;
  onViewChange?: (view: "month") => void;
  onClearFilters?: () => void;
}

const CHIP: Record<string, string> = {
  MEETING: "bg-success/10 border-success/25 text-success",
  CALL: "bg-warning/15 border-warning/30 text-warning-foreground",
  TASK: "bg-info/10 border-info/25 text-info",
  FOLLOW_UP: "bg-primary/10 border-primary/25 text-primary",
  HOLIDAY: "bg-destructive/10 border-destructive/25 text-destructive",
  LEAVE: "bg-muted border-border text-muted-foreground",
  BIRTHDAY: "bg-accent border-primary/20 text-accent-foreground",
};

const DOT: Record<string, string> = {
  MEETING: "bg-success",
  CALL: "bg-warning",
  TASK: "bg-info",
  FOLLOW_UP: "bg-primary",
  HOLIDAY: "bg-destructive",
  LEAVE: "bg-muted-foreground/60",
  BIRTHDAY: "bg-primary",
};

const MonthEventsContext = createContext<{
  eventsByDate: Map<string, CalendarEventRecord[]>;
  onEventClick: CalendarGridProps["onEventClick"];
} | null>(null);

function EventDay({ day, modifiers, children, ...props }: DayProps) {
  const schedule = useContext(MonthEventsContext);
  const events = schedule?.eventsByDate.get(day.isoDate) ?? [];

  return (
    <td {...props} role="cell">
      <div className="mb-1 flex justify-end">
        <span className={cn(
          "flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums",
          modifiers.today && "bg-primary font-semibold text-primary-foreground",
        )}>
          {children}
        </span>
      </div>
      <div className="space-y-1">
        {events.slice(0, 3).map((event) => (
          <Button
            key={event.id}
            type="button"
            variant="outline"
            size="xs"
            onClick={() => schedule?.onEventClick(event)}
            className={cn(
              "h-auto w-full justify-start gap-1 px-1.5 py-0.5 text-left text-xs",
              CHIP[event.type] ?? CHIP.MEETING,
            )}
          >
            {!event.isAllDay && (
              <span className="shrink-0 font-normal tabular-nums">{format(parseISO(event.startTime), "H:mm")}</span>
            )}
            <span className="truncate">{event.title}</span>
          </Button>
        ))}
        {events.length > 3 && (
          <p className="px-1 text-xs font-medium text-muted-foreground">+{events.length - 3} more</p>
        )}
      </div>
    </td>
  );
}

const monthComponents: NonNullable<React.ComponentProps<typeof Calendar>["components"]> = {
  Day: EventDay,
  MonthGrid: (props) => <table {...props} role="table" />,
};

function CalendarMonth({ events, currentDate, onEventClick }: Pick<CalendarGridProps, "events" | "currentDate" | "onEventClick">) {
  const eventsByDate = new Map<string, CalendarEventRecord[]>();
  for (const event of events) {
    const start = parseISO(event.startTime);
    if (!isValid(start)) continue;
    const key = format(start, "yyyy-MM-dd");
    const dayEvents = eventsByDate.get(key);
    if (dayEvents) dayEvents.push(event);
    else eventsByDate.set(key, [event]);
  }

  return (
    <MonthEventsContext.Provider value={{ eventsByDate, onEventClick }}>
      <div className="overflow-x-auto" role="region" aria-label="Monthly schedule" tabIndex={0}>
        <Calendar
          month={currentDate}
          hideNavigation
          aria-label="Monthly events"
          className="min-w-xl bg-transparent p-0"
          classNames={{
            root: "w-full",
            month: "w-full",
            month_caption: "sr-only",
            table: "w-full table-fixed border-collapse",
            weekdays: "border-b border-border bg-muted/40",
            weekday: "border-r border-border/40 py-2 text-center text-xs font-medium text-muted-foreground last:border-r-0",
            week: "h-24 border-b border-border/40 last:border-b-0",
            day: "border-r border-border/40 p-2 align-top last:border-r-0",
            outside: "bg-muted/25 text-muted-foreground",
            today: "bg-primary/5",
          }}
          components={monthComponents}
        />
      </div>
    </MonthEventsContext.Provider>
  );
}

export function CalendarGrid({ events, currentDate, view, onEventClick, onViewChange, onClearFilters }: CalendarGridProps) {
  const renderAgendaView = () => {
    if (events.length === 0) {
      return onClearFilters ? (
        <EmptyState
          variant="filter"
          title="No events match these filters"
          primaryAction={{ label: "Clear filters", icon: FilterX, onClick: onClearFilters, variant: "outline" }}
        />
      ) : (
        <EmptyState icon={CalendarDays} title="No events in this period" />
      );
    }

    const sorted = [...events].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    const grouped: Record<string, CalendarEventRecord[]> = {};
    sorted.forEach(ev => {
      const key = format(parseISO(ev.startTime), "yyyy-MM-dd");
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(ev);
    });

    return (
      <div className="overflow-y-auto h-full">
        <div className="max-w-3xl mx-auto px-6 py-6 space-y-5">
          {Object.entries(grouped).map(([dateStr, dayEvents]) => {
            const date = parseISO(dateStr);
            const isToday = isSameDay(date, new Date());
            return (
              <div
                key={dateStr}
                className="flex gap-5"
              >
                {/* Date stamp */}
                <div className="w-14 flex-shrink-0 text-right pt-0.5">
                  <p className={cn("text-xl font-bold leading-none tabular-nums", isToday ? "text-primary" : "text-foreground")}>
                    {format(date, "d")}
                  </p>
                  <p className={cn("crm-type-overline mt-1", isToday ? "text-primary" : "text-muted-foreground")}>
                    {format(date, "EEE")}
                  </p>
                  {isToday && (
                    <span className="mt-1 inline-block px-1.5 py-0.5 bg-primary/10 border border-primary/20 text-primary crm-type-overline rounded-md">
                      Today
                    </span>
                  )}
                </div>
                {/* Events */}
                <div className="flex-1 space-y-2 relative">
                  <div className="absolute left-[-12px] top-1 bottom-1 w-px bg-border" />
                  {dayEvents.map(ev => (
                    <Button
                      key={ev.id}
                      type="button"
                      onClick={() => onEventClick(ev)}
                      variant="ghost"
                      className="block h-auto w-full whitespace-normal p-0 text-left text-foreground hover:bg-transparent"
                    >
                      <div className={cn(
                        "absolute -left-[17px] top-3.5 w-2.5 h-2.5 rounded-full border-2 border-card",
                        DOT[ev.type] ?? DOT.MEETING
                      )} />
                      <div className="bg-card border border-border rounded-lg p-3 group-hover:border-primary/40 transition-colors">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className={cn("px-2 py-0.5 rounded-md crm-type-overline border", CHIP[ev.type] ?? CHIP.MEETING)}>
                            {ev.type.replace("_", " ")}
                          </span>
                          <span className="flex items-center gap-1 crm-type-caption text-muted-foreground tabular-nums">
                            <Clock className="w-3 h-3" />
                            {ev.isAllDay ? "All Day" : `${format(parseISO(ev.startTime), "h:mm a")} – ${format(parseISO(ev.endTime), "h:mm a")}`}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-tight">
                          {ev.title}
                        </p>
                        {ev.relatedLead && (
                          <p className="crm-type-caption text-muted-foreground mt-1 truncate">
                            {ev.relatedLead.name} · {ev.relatedLead.company}
                          </p>
                        )}
                      </div>
                    </Button>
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
    <div className="min-h-[540px] lg:min-h-[600px] h-full flex flex-col overflow-hidden bg-card rounded-xl border border-border">
      {view === "month" && <CalendarMonth events={events} currentDate={currentDate} onEventClick={onEventClick} />}
      {view === "agenda" && renderAgendaView()}
      {(view === "week" || view === "day") && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
          <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
            <Clock className="w-5 h-5 text-muted-foreground" />
          </div>
          <p className="text-sm font-semibold text-foreground capitalize">{view} View — Coming Soon</p>
          <p className="text-xs text-muted-foreground">Switch to Month or Agenda for now</p>
          <Button variant="outline" size="sm" onClick={() => onViewChange?.("month")}>
            <CalendarDays className="w-3.5 h-3.5" />
            Month View
          </Button>
        </div>
      )}
    </div>
  );
}
