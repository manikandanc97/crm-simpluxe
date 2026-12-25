"use client";

import * as React from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/shared/ui/tooltip";
import {
  formatCompactCurrency,
  formatCurrency,
} from "@/shared/utils/formatters";
import { cn } from "@/shared/lib/utils";

export interface CurrencyValueProps {
  value: unknown;
  currency?: string;
  compact?: boolean;
  className?: string;
  tooltipClassName?: string;
  /** Set false when rendered inside an existing TooltipTrigger to avoid nested tooltips. */
  showTooltip?: boolean;
}

export function CurrencyValue({
  value,
  currency = "INR",
  compact = true,
  className,
  tooltipClassName,
  showTooltip = true,
}: CurrencyValueProps) {
  const fullValue = formatCurrency(value, { currency });
  const displayValue = compact
    ? formatCompactCurrency(value, { currency })
    : fullValue;
  const isCompacted = compact && displayValue !== fullValue;

  if (!isCompacted) {
    return <span className={cn("tabular-nums", className)}>{fullValue}</span>;
  }

  if (!showTooltip) {
    return (
      <span
        className={cn("tabular-nums", className)}
        title={fullValue}
        aria-label={fullValue}
      >
        {displayValue}
      </span>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn("tabular-nums cursor-default", className)}
            aria-label={fullValue}
          >
            {displayValue}
          </span>
        </TooltipTrigger>
        <TooltipContent className={tooltipClassName}>
          <p className="text-xs font-medium tabular-nums">{fullValue}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
