"use client";

import React, { useState } from "react";
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  addDays, isSameMonth, isSameDay, addMonths, subMonths
} from "date-fns";
import { ChevronLeft, ChevronRight, Users, Phone, CheckSquare } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";

interface Summary {
  meetings: number;
  calls: number;
  tasks: number;
}

interface CalendarSidebarProps {
  currentDate: Date;
  onDateSelect: (date: Date) => void;
  summary: Summary;
}

function MiniCalendar({ selected, onSelect }: { selected: Date; onSelect: (d: Date) => void }) {
  const [viewDate, setViewDate] = useState(new Date(selected));
  const today = new Date();

  const monthStart = startOfMonth(viewDate);
  const monthEnd = endOfMonth(viewDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  const rows: Date[][] = [];
  let row: Date[] = [];
  let day = gridStart;
  while (day <= gridEnd) {
    row.push(day);
    if (row.length === 7) { rows.push(row); row = []; }
    day = addDays(day, 1);
  }

  return (
    <div className="select-none">
      {/* Month nav */}
      <div className="flex items-center justify-between mb-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Previous month"
          onClick={() => setViewDate(subMonths(viewDate, 1))}
          className="size-6 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </Button>
        <span className="text-xs font-semibold text-foreground">
          {format(viewDate, "MMMM yyyy")}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Next month"
          onClick={() => setViewDate(addMonths(viewDate, 1))}
          className="size-6 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>

      {/* Day-of-week headers */}
      <div className="grid grid-cols-7 mb-1">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <div key={i} className="text-center crm-type-overline text-muted-foreground/60 py-0.5">
            {d}
          </div>
        ))}
      </div>

      {/* Date grid */}
      {rows.map((week, ri) => (
        <div key={ri} className="grid grid-cols-7">
          {week.map((d, di) => {
            const isSelected = isSameDay(d, selected);
            const isToday = isSameDay(d, today);
            const inMonth = isSameMonth(d, viewDate);
            return (
              <button
                key={di}
                onClick={() => { onSelect(d); setViewDate(d); }}
                className={cn(
                  "aspect-square w-7 h-7 mx-auto flex items-center justify-center crm-type-caption font-medium rounded-full transition-all",
                  isSelected
                    ? "bg-primary text-primary-foreground font-bold"
                    : isToday
                    ? "text-primary font-bold ring-1 ring-primary/30"
                    : inMonth
                    ? "text-foreground hover:bg-muted"
                    : "text-muted-foreground/30"
                )}
              >
                {format(d, "d")}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function CalendarSidebar({ currentDate, onDateSelect, summary }: CalendarSidebarProps) {
  return (
    <aside className="hidden lg:flex w-[272px] xl:w-[292px] flex-shrink-0 flex-col bg-card rounded-xl border border-border p-5 space-y-5 overflow-y-auto">
      {/* Mini Calendar */}
      <div>
        <MiniCalendar selected={currentDate} onSelect={onDateSelect} />
      </div>

      {/* Today's Summary */}
      <div className="pt-4 border-t border-border/70">
        <p className="crm-type-overline text-muted-foreground mb-2.5">
          {"Today's Overview"}
        </p>
        <div className="space-y-2">
          {[
            { icon: Users, label: "Meetings", value: summary.meetings, rowBg: "bg-success/10", text: "text-success" },
            { icon: Phone, label: "Calls", value: summary.calls, rowBg: "bg-warning/15", text: "text-warning-foreground" },
            { icon: CheckSquare, label: "Tasks Due", value: summary.tasks, rowBg: "bg-info/10", text: "text-info" },
          ].map(({ icon: Icon, label, value, rowBg, text }) => (
            <div key={label} className={cn("flex items-center gap-2.5 rounded-lg px-2.5 py-2", rowBg)}>
              <Icon className={cn("w-3.5 h-3.5 shrink-0", text)} />
              <span className="crm-type-caption font-medium text-foreground flex-1">{label}</span>
              <span className={cn("text-sm font-semibold tabular-nums", text)}>{value}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
