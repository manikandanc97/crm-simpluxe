"use client";

import React from "react";
import { cn } from "@/shared/lib/utils";

export interface SimpleBrandLogoProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: "md" | "lg" | "xl";
  textClassName?: string;
}

const SIZE_STYLES = {
  md: { box: "size-8 rounded-md text-base", text: "text-lg", gap: "gap-2" },
  lg: { box: "size-9 rounded-lg text-lg", text: "text-xl", gap: "gap-2.5" },
  xl: { box: "size-10 rounded-lg text-xl", text: "text-2xl", gap: "gap-2.5" },
} as const;

/**
 * Minimal wordmark logo used exclusively on the login page.
 * Does not affect the shared ClixProLogo used in the sidebar or other routes.
 */
export function SimpleBrandLogo({
  size = "lg",
  className,
  textClassName,
  ...props
}: SimpleBrandLogoProps) {
  const styles = SIZE_STYLES[size];

  return (
    <div
      className={cn("inline-flex items-center select-none", styles.gap, className)}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-primary font-sans font-bold text-white shadow-xs",
          styles.box
        )}
      >
        C
      </span>
      <span
        className={cn(
          "font-sans font-semibold tracking-tight leading-none text-foreground",
          styles.text,
          textClassName
        )}
      >
        crm.simpluxe
      </span>
    </div>
  );
}

export default SimpleBrandLogo;
