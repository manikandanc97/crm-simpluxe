"use client";

import React from "react";
import { AppIcon, type AppIconProps } from "@/shared/components/icons/app-icon";

export interface NavAnimatedIconProps extends AppIconProps {
  isActive?: boolean;
}

/**
 * Unified NavAnimatedIcon delegating to the lightweight AppIcon wrapper
 */
export function NavAnimatedIcon({
  isActive,
  active,
  ...rest
}: NavAnimatedIconProps) {
  return <AppIcon active={isActive ?? active} {...rest} />;
}
