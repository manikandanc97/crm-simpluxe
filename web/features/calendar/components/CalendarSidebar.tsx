"use client";

import { Users, Phone, CheckSquare } from "lucide-react";
import { Calendar } from "@/shared/ui/calendar";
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

export function CalendarSidebar({ currentDate, onDateSelect, summary }: CalendarSidebarProps) {
  return (
    <aside className="hidden lg:flex w-[272px] xl:w-[292px] flex-shrink-0 flex-col bg-card rounded-xl border border-border p-5 space-y-5 overflow-y-auto">
      {/* Mini Calendar */}
      <div>
        <Calendar
          aria-label="Calendar date navigation"
          mode="single"
          required
          month={currentDate}
          onMonthChange={onDateSelect}
          selected={currentDate}
          onSelect={onDateSelect}
          className="w-full bg-transparent p-0"
          classNames={{ root: "w-full" }}
        />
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
