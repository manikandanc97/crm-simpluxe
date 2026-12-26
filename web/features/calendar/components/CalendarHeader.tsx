"use client";

import React from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfWeek,
  format,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from "date-fns";
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";

type ViewType = "month" | "week" | "day" | "agenda";

interface CalendarHeaderProps {
  currentDate: Date;
  view: ViewType;
  searchQuery: string;
  onSearchChange: (value: string) => void;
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

export function CalendarHeader({
  currentDate,
  view,
  searchQuery,
  onSearchChange,
  onViewChange,
  onDateChange,
  onNewEvent,
}: CalendarHeaderProps) {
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

  const heading = (() => {
    if (view === "day") return format(currentDate, "EEEE, MMM d");
    if (view === "week") {
      const start = startOfWeek(currentDate);
      const end = endOfWeek(currentDate);
      return `${format(start, "MMM d")} – ${format(end, start.getMonth() === end.getMonth() ? "d, yyyy" : "MMM d, yyyy")}`;
    }
    return format(currentDate, "MMMM yyyy");
  })();

  return (
    <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
      {/* Left: icon + title + nav */}
      <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3 min-w-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="crm-icon-box text-primary shrink-0">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="crm-type-h1 text-foreground leading-none truncate">
              {heading}
            </h1>
            <p className="crm-type-caption text-muted-foreground mt-0.5 hidden sm:block">
              Scheduling Hub
            </p>
          </div>
        </div>

        {/* Date navigation cluster */}
        <div className="flex items-center bg-card rounded-lg p-0.5 sm:ml-1 shrink-0 border border-border shadow-xs">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={handlePrev}
            aria-label="Previous period"
            className="h-7 w-7 rounded-md hover:bg-muted"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDateChange(new Date())}
            className="h-7 px-2.5 crm-type-caption font-medium rounded-md hover:bg-muted"
          >
            Today
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={handleNext}
            aria-label="Next period"
            className="h-7 w-7 rounded-md hover:bg-muted"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Right: search + view toggle + CTA */}
      <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
        <div className="relative hidden md:block">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search events…"
            aria-label="Search events"
            className={cn(
              "w-48 pl-8 h-8 bg-card border-border shadow-xs text-xs",
              searchQuery && "pr-7"
            )}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* View toggle segment */}
        <div className="flex flex-1 min-w-0 sm:flex-none sm:inline-flex h-8 items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              onClick={() => onViewChange(id)}
              aria-pressed={view === id}
              className={cn(
                "flex-1 sm:flex-none justify-center h-7 gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 crm-type-caption font-medium rounded-md transition-colors",
                view === id
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="hidden sm:block size-3.5 shrink-0" aria-hidden="true" />
              {label}
            </Button>
          ))}
        </div>

        <Button
          onClick={onNewEvent}
          size="sm"
          aria-label="New Event"
          className="h-8 w-8 p-0 sm:w-auto sm:px-3 gap-1.5 crm-type-caption font-semibold shrink-0 shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">New Event</span>
        </Button>
      </div>
    </div>
  );
}
