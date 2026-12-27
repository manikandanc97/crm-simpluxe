"use client";

import { useState, type ComponentProps, type ReactElement } from "react";
import { format, isValid, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Calendar } from "@/shared/ui/calendar";
import { Input } from "@/shared/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { cn } from "@/shared/lib/utils";

interface CalendarPopoverProps {
  trigger: ReactElement;
  selected?: Date;
  onSelect: (date?: Date) => void;
  disabled?: (date: Date) => boolean;
  required?: boolean;
}

export function CalendarPopover({
  trigger,
  selected,
  onSelect,
  disabled,
  required = false,
}: CalendarPopoverProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start" aria-label="Choose date">
        <Calendar
          mode="single"
          defaultMonth={selected}
          selected={selected}
          disabled={disabled}
          required={required}
          autoFocus
          onSelect={(date: Date | undefined) => {
            onSelect(date);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

interface DateInputProps extends Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange"> {
  value?: string;
  onChange: (value: string) => void;
}

export function DateInput({
  value = "",
  onChange,
  disabled,
  readOnly,
  className,
  placeholder = "YYYY-MM-DD",
  min,
  max,
  ref,
  ...props
}: DateInputProps) {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseISO(value) : undefined;
  const selected = parsed && isValid(parsed) && parsed.getFullYear() > 0 ? parsed : undefined;
  const minDate = typeof min === "string" && /^\d{4}-\d{2}-\d{2}$/.test(min) ? parseISO(min) : undefined;
  const maxDate = typeof max === "string" && /^\d{4}-\d{2}-\d{2}$/.test(max) ? parseISO(max) : undefined;
  const validMin = minDate && isValid(minDate) ? minDate : undefined;
  const validMax = maxDate && isValid(maxDate) ? maxDate : undefined;
  const isDateDisabled =
    validMin || validMax
      ? (date: Date) =>
          Boolean((validMin && date < validMin) || (validMax && date > validMax))
      : undefined;

  return (
    <div className="relative w-full min-w-0">
      <Input
        {...props}
        ref={(input) => {
          input?.setCustomValidity(value && !selected ? "Enter a valid date in YYYY-MM-DD format." : "");
          if (typeof ref === "function") return ref(input);
          if (ref) ref.current = input;
        }}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        title="Date format: YYYY-MM-DD"
        disabled={disabled}
        readOnly={readOnly}
        className={cn("pr-10", className)}
      />
      <CalendarPopover
        selected={selected}
        disabled={isDateDisabled}
        onSelect={(date) => onChange(date ? format(date, "yyyy-MM-dd") : "")}
        required
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="absolute right-1 top-1/2 -translate-y-1/2"
            aria-label="Open date picker"
            disabled={disabled || readOnly}
          >
            <CalendarIcon aria-hidden="true" />
          </Button>
        }
      />
    </div>
  );
}
