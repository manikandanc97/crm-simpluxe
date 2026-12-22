"use client";

import React from "react";
import { Users, Phone, CheckSquare, Sparkles } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";

export interface CalendarFilters {
  meetings: boolean;
  calls: boolean;
  tasks: boolean;
  leaves: boolean;
}

interface FilterCounts {
  meetings?: number;
  calls?: number;
  tasks?: number;
  leaves?: number;
}

interface CalendarFilterBarProps {
  filters: CalendarFilters;
  onFilterChange: (key: keyof CalendarFilters, value: boolean) => void;
  onSelectAll?: () => void;
  counts?: FilterCounts;
  className?: string;
}

const FILTER_ITEMS = [
  {
    key: "meetings" as const,
    label: "Meetings",
    icon: Users,
    activeClass: "bg-success/10 text-success border-success/25 hover:bg-success/15",
    dotClass: "bg-success",
    badgeClass: "bg-success/15 text-success",
  },
  {
    key: "calls" as const,
    label: "Calls & Follow-ups",
    icon: Phone,
    activeClass: "bg-warning/15 text-warning-foreground border-warning/30 hover:bg-warning/20",
    dotClass: "bg-warning",
    badgeClass: "bg-warning/20 text-warning-foreground",
  },
  {
    key: "tasks" as const,
    label: "Tasks Due",
    icon: CheckSquare,
    activeClass: "bg-info/10 text-info border-info/25 hover:bg-info/15",
    dotClass: "bg-info",
    badgeClass: "bg-info/15 text-info",
  },
  {
    key: "leaves" as const,
    label: "Holidays & Leave",
    icon: Sparkles,
    activeClass: "bg-destructive/10 text-destructive border-destructive/25 hover:bg-destructive/15",
    dotClass: "bg-destructive",
    badgeClass: "bg-destructive/15 text-destructive",
  },
];

export function CalendarFilterBar({
  filters,
  onFilterChange,
  onSelectAll,
  counts,
  className,
}: CalendarFilterBarProps) {
  const allSelected = Object.values(filters).every(Boolean);

  const toggleAll = () => {
    if (onSelectAll) {
      onSelectAll();
      return;
    }
    const nextState = !allSelected;
    (Object.keys(filters) as (keyof CalendarFilters)[]).forEach((k) => {
      onFilterChange(k, nextState);
    });
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-card border border-border",
        className
      )}
    >
      {/* Left: Filter Pills / Legend */}
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTER_ITEMS.map((item) => {
          const isActive = filters[item.key];
          const count = counts?.[item.key];

          return (
            <Button
              key={item.key}
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={isActive}
              onClick={() => onFilterChange(item.key, !isActive)}
              className={cn(
                "h-7 gap-1.5 px-2.5 text-xs font-medium border shadow-none transition-colors select-none",
                isActive
                  ? item.activeClass
                  : "bg-transparent text-muted-foreground border-border/60 hover:bg-muted/50 hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "w-2 h-2 rounded-full shrink-0",
                  isActive ? item.dotClass : "bg-muted-foreground/30"
                )}
                aria-hidden="true"
              />
              <span>{item.label}</span>
              {count !== undefined && count > 0 && (
                <span
                  className={cn(
                    "px-1.5 rounded-full text-[10px] font-semibold tabular-nums leading-4",
                    isActive
                      ? item.badgeClass
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {count}
                </span>
              )}
            </Button>
          );
        })}
      </div>

      {/* Right: Quick Toggle / Reset */}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        onClick={toggleAll}
        className="text-xs font-medium text-muted-foreground hover:text-foreground px-2 h-7 ml-auto sm:ml-0 select-none"
      >
        {allSelected ? "Hide all" : "Show all"}
      </Button>
    </div>
  );
}
