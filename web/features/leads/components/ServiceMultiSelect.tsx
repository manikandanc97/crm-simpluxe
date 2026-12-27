"use client";

import * as React from "react";
import { Briefcase, ChevronDown, Plus, X } from "lucide-react";
import { FieldIcon } from "@/shared/components/form-fields";
import { PROJECT_WORK_TYPES } from "@/shared/constants/project-work-types";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";

export function parseServiceList(value?: string | null): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of value.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export interface ServiceMultiSelectProps {
  value?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function ServiceMultiSelect({
  value = "",
  onChange,
  onBlur,
  placeholder = "Select services",
  disabled = false,
  className,
}: ServiceMultiSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [customInput, setCustomInput] = React.useState("");
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (!open || !el) return;
    const stopPropagation = (e: Event) => {
      e.stopPropagation();
    };
    el.addEventListener("wheel", stopPropagation, { passive: true });
    el.addEventListener("touchmove", stopPropagation, { passive: true });
    return () => {
      el.removeEventListener("wheel", stopPropagation);
      el.removeEventListener("touchmove", stopPropagation);
    };
  }, [open]);

  const selected = React.useMemo(() => parseServiceList(value), [value]);

  const allOptions = React.useMemo(() => {
    const base: string[] = [...PROJECT_WORK_TYPES];
    const baseKeys = new Set(base.map((item) => item.toLowerCase()));
    const extras = selected.filter((item) => !baseKeys.has(item.toLowerCase()));
    return [...extras, ...base];
  }, [selected]);

  const isSelected = React.useCallback(
    (item: string) => {
      const target = item.toLowerCase();
      return selected.some((s) => s.toLowerCase() === target);
    },
    [selected]
  );

  const toggleOption = React.useCallback(
    (item: string) => {
      const target = item.toLowerCase();
      const exists = selected.some((s) => s.toLowerCase() === target);
      const next = exists
        ? selected.filter((s) => s.toLowerCase() !== target)
        : [...selected, item];
      onChange(next.join(", "));
    },
    [selected, onChange]
  );

  const removeOption = React.useCallback(
    (item: string) => {
      const target = item.toLowerCase();
      const next = selected.filter((s) => s.toLowerCase() !== target);
      onChange(next.join(", "));
    },
    [selected, onChange]
  );

  const handleAddCustom = React.useCallback(() => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    if (!isSelected(trimmed)) {
      onChange([...selected, trimmed].join(", "));
    }
    setCustomInput("");
  }, [customInput, isSelected, onChange, selected]);

  const handleClear = React.useCallback(() => {
    onChange("");
  }, [onChange]);

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) onBlur?.();
      }}
    >
      <div className={cn("relative flex items-center w-full group", className)}>
        <FieldIcon icon={Briefcase} />
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-expanded={open}
            className={cn(
              "flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background py-1.5 pl-9 pr-3 text-left text-sm shadow-xs transition-colors outline-none",
              "hover:border-border focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
              "disabled:cursor-not-allowed disabled:opacity-50",
              selected.length === 0 && "text-muted-foreground"
            )}
          >
            <div className="flex flex-1 flex-wrap items-center gap-1 min-w-0">
              {selected.length === 0 ? (
                <span className="truncate text-sm">{placeholder}</span>
              ) : (
                selected.map((item) => (
                  <Badge
                    key={item}
                    variant="secondary"
                    className="max-w-full gap-1 rounded-md border border-border/60 bg-muted/80 px-1.5 py-0 crm-type-caption font-medium text-foreground"
                  >
                    <span className="truncate">{item}</span>
                    {!disabled && (
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={`Remove ${item}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          removeOption(item);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            e.stopPropagation();
                            removeOption(item);
                          }
                        }}
                        className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-xs text-muted-foreground hover:bg-foreground/10 hover:text-foreground transition-colors"
                      >
                        <X className="size-2.5" />
                      </span>
                    )}
                  </Badge>
                ))
              )}
            </div>
            <ChevronDown
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-150",
                open && "rotate-180"
              )}
            />
          </button>
        </PopoverTrigger>
      </div>

      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-60 p-2"
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        <div
          ref={scrollRef}
          className="max-h-64 overflow-y-auto overscroll-contain space-y-0.5 pr-1"
        >
          {allOptions.map((option) => {
            const checked = isSelected(option);
            return (
              <div
                key={option}
                role="option"
                aria-selected={checked}
                tabIndex={0}
                onClick={() => toggleOption(option)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleOption(option);
                  }
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors outline-none",
                  "hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent",
                  checked && "bg-muted/60 font-medium"
                )}
              >
                <Checkbox
                  checked={checked}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="pointer-events-none"
                />
                <span className="truncate">{option}</span>
              </div>
            );
          })}
        </div>

        <div className="mt-2 border-t border-border/70 pt-2">
          <div className="flex items-center gap-1.5">
            <Input
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCustom();
                }
              }}
              placeholder="Add custom service..."
              className="h-8 text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddCustom}
              disabled={!customInput.trim()}
              className="h-8 px-2 shrink-0 gap-1 text-xs"
            >
              <Plus className="size-3.5" />
              Add
            </Button>
          </div>

          {selected.length > 0 && (
            <div className="mt-2 flex items-center justify-between px-1">
              <span className="crm-type-caption text-muted-foreground">
                {selected.length} selected
              </span>
              <button
                type="button"
                onClick={handleClear}
                className="crm-type-caption font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
