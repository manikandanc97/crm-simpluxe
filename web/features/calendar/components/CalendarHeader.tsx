"use client";

import React from "react";
import { format, addMonths, subMonths, addWeeks, subWeeks, addDays, subDays } from "date-fns";
import { CalendarRange, List, type LucideIcon, ChevronLeft, ChevronRight, CalendarDays, Plus, Search } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";

type ViewType = "month" | "week" | "day" | "agenda";

interface CalendarHeaderProps {
  currentDate: Date;
  view: ViewType;
  onViewChange: (view: ViewType) => void;
  onDateChange: (date: Date) => void;
  onNewEvent: () => void;
}

const VIEWS: { id: ViewType; label: string; icon: LucideIcon }[] = [
  { id: "month", label: "Month", icon: CalendarDays },
  { id: "week", label: "Week", icon: CalendarRange },
  { id: "day", label: "Day", icon: CalendarDays },
  { id: "agenda", label: "Agenda", icon: List },
];

export function CalendarHeader({ currentDate, view, onViewChange, onDateChange, onNewEvent }: CalendarHeaderProps) {
  const handlePrev = () => {
    if (view === "month") onDateChange(subMonths(currentDate, 1));
    else if (view === "week") onDateChange(subWeeks(currentDate, 1));
    else onDateChange(subDays(currentDate, 1));
  };

  const handleNext = () => {
    if (view === "month") onDateChange(addMonths(currentDate, 1));
    else if (view === "week") onDateChange(addWeeks(currentDate, 1));
    else onDateChange(addDays(currentDate, 1));
  };

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
      {/* Left: icon + title + nav */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="crm-icon-box text-primary flex-shrink-0">
          <CalendarDays className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h1 className="crm-type-h1 text-foreground leading-none truncate">
            {view === "day"
              ? format(currentDate, "EEEE, MMMM d")
              : format(currentDate, "MMMM yyyy")}
          </h1>
          <p className="crm-type-caption text-muted-foreground mt-0.5 hidden sm:block">Scheduling Hub</p>
        </div>

        {/* Nav controls */}
        <div className="flex items-center bg-muted rounded-lg p-0.5 ml-1 flex-shrink-0 border border-border/60">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={handlePrev}
            aria-label="Previous period"
            className="h-7 w-7 rounded-md hover:bg-background"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDateChange(new Date())}
            className="h-7 px-2.5 crm-type-caption font-medium rounded-md hover:bg-background"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Today
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={handleNext}
            aria-label="Next period"
            className="h-7 w-7 rounded-md hover:bg-background"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Right: search + view toggle + CTA */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative hidden md:block">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            placeholder="Search events…"
            aria-label="Search events"
            className="w-44 pl-8 h-8 bg-background border-border shadow-none text-xs"
          />
        </div>

        {/* View toggle segment */}
        <div className="inline-flex h-8 items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              onClick={() => onViewChange(id)}
              aria-pressed={view === id}
              className={cn(
                "h-7 gap-1 px-1.5 sm:px-2 crm-type-caption font-medium rounded-md transition-colors",
                view === id
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-3 shrink-0" aria-hidden="true" />
              {label}
            </Button>
          ))}
        </div>

        <Button onClick={onNewEvent} size="sm" className="gap-1.5 h-8 crm-type-caption font-semibold flex-shrink-0">
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New Event</span>
        </Button>
      </div>
    </div>
  );
}
