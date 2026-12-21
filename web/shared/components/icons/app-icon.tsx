"use client";

import React from "react";
import { Layers, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/lib/utils";

export interface AppIconProps {
  name?: string;
  href?: string;
  icon?: LucideIcon | React.ComponentType<{ className?: string; size?: number; [key: string]: unknown }>;
  size?: number;
  className?: string;
  active?: boolean;
  isHovered?: boolean;
  disableHover?: boolean;
  animateOnMount?: boolean;
  standalone?: boolean;
  triggerAnimation?: number | string;
  duration?: number;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * Lightweight, tree-shakable AppIcon wrapper.
 * Accepts a direct `icon` component without pulling in the full icon registry.
 */
export function AppIcon({
  icon: IconProp,
  size = 18,
  className = "",
  onClick,
}: AppIconProps) {
  const IconComp = (IconProp as LucideIcon) || Layers;

  return (
    <span
      data-animate-icon="true"
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center justify-center select-none",
        onClick ? "cursor-pointer pointer-events-auto" : "pointer-events-none"
      )}
    >
      <IconComp size={size} className={cn("shrink-0 select-none", className)} />
    </span>
  );
}
