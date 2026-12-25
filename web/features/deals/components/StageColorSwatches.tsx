"use client";

import React from "react";
import { Check } from "lucide-react";
import {
  COLOR_PRESETS,
  normalizeStageColor,
} from "../constants/deal-settings.constants";
import { cn } from "@/shared/lib/utils";

export interface StageColorSwatchesProps {
  value: string;
  onChange: (color: string) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Inline swatch picker using Simpluxe CRM standard semantic & palette tokens.
 * Renders directly in document flow so it never misaligns inside modals or drawers.
 */
export function StageColorSwatches({
  value,
  onChange,
  ariaLabel = "Choose stage color",
  className,
}: StageColorSwatchesProps) {
  const activeKey = normalizeStageColor(value);

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("flex flex-wrap items-center gap-1.5", className)}
    >
      {COLOR_PRESETS.map((preset) => {
        const isSelected = preset.value === activeKey;
        return (
          <button
            key={preset.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={preset.name}
            title={preset.name}
            onClick={() => onChange(preset.value)}
            className={cn(
              "flex size-6 items-center justify-center rounded-full border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              preset.classes.swatch,
              isSelected
                ? "border-foreground/40 ring-2 ring-ring/50 ring-offset-1 ring-offset-background scale-105"
                : "border-transparent opacity-85 hover:opacity-100 hover:scale-105"
            )}
          >
            {isSelected && (
              <Check className="size-3 text-white drop-shadow-xs" strokeWidth={3} />
            )}
          </button>
        );
      })}
    </div>
  );
}
