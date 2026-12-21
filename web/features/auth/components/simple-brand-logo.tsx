"use client";

import React from "react";
import { cn } from "@/shared/lib/utils";

export type BrandLogoSize = "xs" | "sm" | "md" | "lg" | "xl" | "2xl";

export interface SimpleBrandLogoProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: BrandLogoSize;
  showText?: boolean;
  pixelSize?: number;
  iconClassName?: string;
  textClassName?: string;
}

const SIZE_STYLES: Record<BrandLogoSize, { box: string; text: string; gap: string }> = {
  xs: { box: "size-5 rounded-sm text-xs", text: "text-sm", gap: "gap-1.5" },
  sm: { box: "size-6 rounded-md text-sm", text: "text-base", gap: "gap-1.5" },
  md: { box: "size-8 rounded-md text-base", text: "text-lg", gap: "gap-2" },
  lg: { box: "size-9 rounded-lg text-lg", text: "text-xl", gap: "gap-2.5" },
  xl: { box: "size-10 rounded-lg text-xl", text: "text-2xl", gap: "gap-2.5" },
  "2xl": { box: "size-12 rounded-xl text-2xl", text: "text-3xl", gap: "gap-3" },
};

/**
 * Single minimal brand mark definition for crm.simpluxe.
 * Renders a rounded-square green box with a crisp white "C", plus the
 * "crm.simpluxe" wordmark when expanded (`showText={true}`).
 */
export function SimpleBrandLogo({
  size = "lg",
  showText = true,
  pixelSize,
  className,
  iconClassName,
  textClassName,
  ...props
}: SimpleBrandLogoProps) {
  const styles = SIZE_STYLES[size] || SIZE_STYLES.lg;
  const iconStyle = pixelSize
    ? {
        width: `${pixelSize}px`,
        height: `${pixelSize}px`,
        fontSize: `${Math.max(10, Math.round(pixelSize * 0.58))}px`,
      }
    : undefined;

  return (
    <div
      className={cn(
        "inline-flex items-center justify-center select-none",
        showText && styles.gap,
        className
      )}
      {...props}
    >
      <span
        role={showText ? undefined : "img"}
        aria-label={showText ? undefined : "crm.simpluxe"}
        aria-hidden={showText ? "true" : undefined}
        style={iconStyle}
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-primary font-sans font-bold leading-none text-white shadow-xs",
          styles.box,
          iconClassName
        )}
      >
        C
      </span>
      {showText && (
        <span
          className={cn(
            "font-sans font-semibold tracking-tight leading-none text-foreground",
            styles.text,
            textClassName
          )}
        >
          crm.simpluxe
        </span>
      )}
    </div>
  );
}

export default SimpleBrandLogo;
