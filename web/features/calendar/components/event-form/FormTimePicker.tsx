"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { FieldIcon } from "@/shared/components/form-fields";
import { Button } from "@/shared/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { cn } from "@/shared/lib/utils";
import {
  formatTimeOptionLabel,
  parseTime24,
  toTime24,
} from "./event-form-helpers";

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES_60 = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0")
);

export function FormTimePicker({
  name,
  label,
  required = false,
  onSelectValue,
}: {
  name: "startTime" | "endTime";
  label: string;
  required?: boolean;
  onSelectValue?: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const hourRef = useRef<HTMLButtonElement | null>(null);
  const minuteRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      hourRef.current?.scrollIntoView({ block: "center" });
      minuteRef.current?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <FormField
      name={name}
      render={({ field }) => {
        const { hour12, minute, period } = parseTime24(field.value);
        const updateTime = (
          nextHour: number,
          nextMinute: string,
          nextPeriod: "AM" | "PM"
        ) => {
          const nextValue = toTime24(nextHour, nextMinute, nextPeriod);
          field.onChange(nextValue);
          onSelectValue?.(nextValue);
        };

        return (
          <FormItem className="group">
            <FormLabel required={required}>{label}</FormLabel>
            <Popover modal open={open} onOpenChange={setOpen}>
              <div className="relative flex items-center w-full">
                <FieldIcon iconName="clock" />
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={open}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      className={cn(
                        "h-9 w-full justify-between rounded-md border border-input bg-background pl-9 pr-3 text-xs font-medium text-foreground shadow-xs hover:border-border hover:bg-background",
                        !field.value && "text-muted-foreground"
                      )}
                    >
                      <span className="truncate tabular-nums">
                        {field.value
                          ? formatTimeOptionLabel(field.value)
                          : "Select time"}
                      </span>
                      <ChevronDown className="ml-2 size-4 shrink-0 text-muted-foreground" />
                    </Button>
                  </FormControl>
                </PopoverTrigger>
              </div>
              <PopoverContent
                side="bottom"
                align="start"
                sideOffset={4}
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                className="pointer-events-auto w-54 rounded-xl border border-border bg-popover p-2 shadow-elevated"
              >
                <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 pb-1.5 border-b border-border/60 crm-type-overline font-semibold uppercase tracking-wide text-muted-foreground text-center">
                  <span>Hr</span>
                  <span>Min</span>
                  <span className="w-11">Mer</span>
                </div>
                <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 pt-1.5">
                  {/* Hour column */}
                  <div
                    role="listbox"
                    aria-label={`${label} hour`}
                    className="max-h-48 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5"
                  >
                    {HOURS_12.map((h) => {
                      const isSelected = h === hour12;
                      return (
                        <button
                          key={h}
                          ref={isSelected ? hourRef : undefined}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => updateTime(h, minute, period)}
                          className={cn(
                            "flex w-full items-center justify-center rounded-md py-1 text-xs tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          {String(h).padStart(2, "0")}
                        </button>
                      );
                    })}
                  </div>

                  {/* Minute column (00-59) */}
                  <div
                    role="listbox"
                    aria-label={`${label} minute`}
                    className="max-h-48 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5"
                  >
                    {MINUTES_60.map((m) => {
                      const isSelected = m === minute;
                      return (
                        <button
                          key={m}
                          ref={isSelected ? minuteRef : undefined}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => updateTime(hour12, m, period)}
                          className={cn(
                            "flex w-full items-center justify-center rounded-md py-1 text-xs tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>

                  {/* AM / PM column */}
                  <div
                    role="listbox"
                    aria-label={`${label} AM or PM`}
                    className="flex flex-col gap-1 w-11"
                  >
                    {(["AM", "PM"] as const).map((p) => {
                      const isSelected = p === period;
                      return (
                        <button
                          key={p}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => updateTime(hour12, minute, p)}
                          className={cn(
                            "flex w-full items-center justify-center rounded-md py-1.5 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-end pt-2 mt-2 border-t border-border/60">
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => setOpen(false)}
                    className="h-7 px-3 text-xs"
                  >
                    <Check className="size-3.5 mr-1" />
                    Done
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}
