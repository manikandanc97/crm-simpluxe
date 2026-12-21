"use client";

import React from "react";
import { cn } from "@/shared/lib/utils";
import {
  SimpleBrandLogo,
  type BrandLogoSize,
} from "@/features/auth/components/simple-brand-logo";

export type LogoSize = BrandLogoSize;

export interface LogoProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "full" | "icon" | "badge";
  size?: LogoSize;
  className?: string;
  iconClassName?: string;
  textClassName?: string;
  showText?: boolean;
  animated?: boolean;
}

/**
 * Shared brand icon wrapper delegating to SimpleBrandLogo (icon-only mode).
 * Kept under the ClixProIcon export name for backward compatibility with callers.
 */
export function ClixProIcon({
  size = "md",
  className,
  pixelSize,
}: {
  size?: LogoSize;
  className?: string;
  pixelSize?: number;
}) {
  return (
    <SimpleBrandLogo
      size={size}
      showText={false}
      pixelSize={pixelSize}
      className={className}
    />
  );
}

/**
 * Shared brand logo wrapper delegating to SimpleBrandLogo.
 * Kept under the ClixProLogo export name for backward compatibility with callers.
 */
export function ClixProLogo({
  variant = "full",
  size = "md",
  className,
  iconClassName,
  textClassName,
  showText = true,
  animated: _animated = false,
  ...props
}: LogoProps) {
  if (variant === "icon" || !showText) {
    return (
      <SimpleBrandLogo
        size={size}
        showText={false}
        className={className}
        iconClassName={iconClassName}
        {...props}
      />
    );
  }

  if (variant === "badge") {
    return (
      <div
        className={cn(
          "inline-flex items-center justify-center p-1.5 rounded-xl bg-primary/10 border border-primary/20 shadow-sm transition-colors duration-200 hover:bg-primary/15",
          className
        )}
        {...props}
      >
        <SimpleBrandLogo
          size={size}
          showText={false}
          iconClassName={iconClassName}
        />
      </div>
    );
  }

  return (
    <SimpleBrandLogo
      size={size}
      showText={true}
      className={className}
      iconClassName={iconClassName}
      textClassName={textClassName}
      {...props}
    />
  );
}

export default ClixProLogo;
