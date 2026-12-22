"use client";

import React from "react";
import {
  format, startOfWeek, addDays, startOfMonth, endOfMonth,
  endOfWeek, isSameMonth, isSameDay, parseISO
} from "date-fns";
import { CalendarDays, Clock } from "lucide-react";
import { EmptyState } from "@/shared/components/EmptyState";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";

interface CalendarGridProps {
  events: ReturnType<typeof JSON.parse>[];
  currentDate: Date;
  view: "month" | "week" | "day" | "agenda";
  onEventClick: (event: ReturnType<typeof JSON.parse>) => void;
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

const DAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function CalendarGrid({ events, currentDate, view, onEventClick, onViewChange, onClearFilters }: CalendarGridProps) {

  const renderMonthView = () => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(monthStart);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const weeks: Date[][] = [];
    let week: Date[] = [];
    let d = gridStart;
    while (d <= gridEnd) {
      week.push(d);
      if (week.length === 7) { weeks.push(week); week = []; }
      d = addDays(d, 1);
    }
    const today = new Date();

    return (
      <div className="flex flex-col h-full overflow-hidden">
        {/* Day labels */}
        <div className="grid grid-cols-7 border-b border-border/50 bg-muted/40 flex-shrink-0">
          {DAY_HEADERS.map(dh => (
            <div key={dh} className="py-2 text-center crm-type-overline text-muted-foreground/60 border-r border-border/30 last:border-r-0">
              {dh}
            </div>
          ))}
        </div>
        {/* Weeks grid — let it grow */}
        <div className="flex-1 grid" style={{ gridTemplateRows: `repeat(${weeks.length}, 1fr)` }}>
          {weeks.map((wk, wi) => (
            <div key={wi} className="grid grid-cols-7 border-b border-border/30 last:border-b-0">
              {wk.map((day, di) => {
                const dayEvents = events.filter(e => { try { return isSameDay(parseISO(e.startTime), day); } catch { return false; } });
                const isToday = isSameDay(day, today);
                const inMonth = isSameMonth(day, monthStart);
                return (
                  <div
                    key={di}
                    className={cn(
                      "border-r border-border/40 last:border-r-0 p-2 overflow-hidden transition-colors",
                      !inMonth ? "bg-muted/25 text-muted-foreground/60" : isToday ? "bg-primary/5 ring-1 ring-inset ring-primary/20" : "bg-card hover:bg-muted/30"
                    )}
                  >
                    {/* Date number */}
                    <div className="flex justify-end mb-1.5">
                      <span className={cn(
                        "w-6 h-6 crm-type-caption flex items-center justify-center rounded-full font-medium tabular-nums",
                        isToday ? "bg-primary text-primary-foreground font-semibold" : inMonth ? "text-foreground" : "text-muted-foreground/60"
                      )}>
                        {format(day, "d")}
                      </span>
                    </div>
                    {/* Event chips */}
                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map(ev => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onEventClick(ev)}
                          className={cn(
                            "w-full text-left text-[11px] font-medium px-1.5 py-0.5 rounded-md truncate border cursor-pointer",
                            "transition-opacity hover:opacity-80",
                            CHIP[ev.type] ?? CHIP.MEETING
                          )}
                        >
                          {!ev.isAllDay && (
                            <span className="opacity-70 mr-1 font-normal tabular-nums">
                              {format(parseISO(ev.startTime), "H:mm")}
                            </span>
                          )}
                          {ev.title}
                        </button>
                      ))}
                      {dayEvents.length > 3 && (
                        <p className="text-[11px] text-muted-foreground font-medium px-1 tabular-nums">
                          +{dayEvents.length - 3} more
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderAgendaView = () => {
    if (events.length === 0) {
      return onClearFilters ? (
        <EmptyState
          variant="filter"
          title="No events match these filters"
          primaryAction={{ label: "Clear filters", onClick: onClearFilters, variant: "outline" }}
        />
      ) : (
        <EmptyState icon={CalendarDays} title="No events in this period" />
      );
    }

    const sorted = [...events].sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    const grouped: Record<string, ReturnType<typeof JSON.parse>[]> = {};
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
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onEventClick(ev)}
                      className="w-full text-left group relative block"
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
    <div className="min-h-[540px] lg:min-h-[600px] h-full flex flex-col overflow-hidden bg-card rounded-xl border border-border">
      {view === "month" && renderMonthView()}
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
