import type { StatusVariant } from "@/shared/components/StatusBadge";

/**
 * Canonical quotation-status → StatusBadge variant mapping.
 * Single source of truth used by quotation tables and views.
 */
export const QUOTATION_STATUS_VARIANT = {
  ACCEPTED: "success",
  APPROVED: "success",
  SENT:     "info",
  DRAFT:    "neutral",
  REJECTED: "destructive",
  EXPIRED:  "warning",
} as const satisfies Record<string, StatusVariant>;

export const LOCKED_STAGES = new Set(["WON", "LOST"]);

export const QUOTATION_STATUS_LABEL = {
  ACCEPTED: "Accepted",
  APPROVED: "Approved",
  SENT:     "Sent",
  DRAFT:    "Draft",
  REJECTED: "Rejected",
  EXPIRED:  "Expired",
} as const satisfies Record<keyof typeof QUOTATION_STATUS_VARIANT, string>;

/**
 * Returns the canonical StatusBadge variant for a given quotation status string.
 * Falls back to "neutral" for any unknown value.
 */
export function getQuotationStatusVariant(
  status: string | undefined
): StatusVariant {
  return (
    QUOTATION_STATUS_VARIANT[status as keyof typeof QUOTATION_STATUS_VARIANT] ??
    "neutral"
  );
}

/**
 * Returns the canonical Title Case display label for a given quotation status string.
 */
export function getQuotationStatusLabel(status: string | undefined): string {
  const key = (status || "DRAFT").toUpperCase();
  const known = QUOTATION_STATUS_LABEL[key as keyof typeof QUOTATION_STATUS_LABEL];
  if (known) return known;
  return key
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
