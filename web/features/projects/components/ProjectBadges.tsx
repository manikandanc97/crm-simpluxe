"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { cn } from "@/shared/lib/utils";
import type {
  DerivedProjectPaymentStatus,
  ProjectStatus,
} from "@/shared/types/project";
import {
  PAYMENT_STATUS_META,
  PROJECT_STATUS_META,
} from "../utils/project-display";

export function ProjectStatusBadge({
  status,
  className,
}: {
  status: ProjectStatus;
  className?: string;
}) {
  const meta = PROJECT_STATUS_META[status] ?? PROJECT_STATUS_META.NOT_STARTED;
  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1.5 font-medium whitespace-nowrap text-xs px-2 py-0.5 rounded-full border",
        meta.className,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full shrink-0", meta.dotClass)} />
      {meta.label}
    </Badge>
  );
}

export function ProjectPaymentBadge({
  status,
  className,
}: {
  status: DerivedProjectPaymentStatus;
  className?: string;
}) {
  const meta =
    PAYMENT_STATUS_META[status] ?? PAYMENT_STATUS_META.UNSPECIFIED_TAX_BASIS;
  const isAmbiguous = status === "UNSPECIFIED_TAX_BASIS";
  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1 font-medium whitespace-nowrap text-xs px-2 py-0.5 rounded-full border",
        meta.className,
        className
      )}
    >
      {isAmbiguous && <AlertTriangle className="size-3 shrink-0" />}
      {meta.label}
    </Badge>
  );
}
