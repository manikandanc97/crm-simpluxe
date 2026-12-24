import type {
  DerivedProjectPaymentStatus,
  MilestoneStatus,
  ProjectFinancialSummary,
  ProjectStatus,
  ProjectTaxBasis,
} from "@/shared/types/project";

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; className: string; dotClass: string }
> = {
  NOT_STARTED: {
    label: "Not Started",
    className: "bg-muted text-muted-foreground border-border/50",
    dotClass: "bg-muted-foreground",
  },
  IN_PROGRESS: {
    label: "In Progress",
    className: "bg-info/15 text-info border-info/25",
    dotClass: "bg-info",
  },
  CLIENT_REVIEW: {
    label: "Client Review",
    className: "bg-violet-500/15 text-violet-700 border-violet-500/25",
    dotClass: "bg-violet-500",
  },
  ON_HOLD: {
    label: "On Hold",
    className: "bg-warning/15 text-warning-foreground border-warning/30",
    dotClass: "bg-warning",
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-success/15 text-success border-success/25",
    dotClass: "bg-success",
  },
  CLOSED: {
    label: "Closed",
    className: "bg-success/15 text-success border-success/25",
    dotClass: "bg-success",
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-destructive/15 text-destructive border-destructive/25",
    dotClass: "bg-destructive",
  },
};

export const PAYMENT_STATUS_META: Record<
  DerivedProjectPaymentStatus,
  { label: string; className: string }
> = {
  UNSPECIFIED_TAX_BASIS: {
    label: "GST Basis Needed",
    className: "bg-warning/15 text-warning-foreground border-warning/30",
  },
  UNBILLED: {
    label: "Unbilled",
    className: "bg-muted text-muted-foreground border-border/50",
  },
  PENDING: {
    label: "Pending",
    className: "bg-warning/15 text-warning-foreground border-warning/30",
  },
  PARTIALLY_PAID: {
    label: "Partially Paid",
    className: "bg-info/15 text-info border-info/25",
  },
  PAID: {
    label: "Paid in Full",
    className: "bg-success/15 text-success border-success/25",
  },
};

export const TAX_BASIS_META: Record<
  ProjectTaxBasis,
  { label: string; shortLabel: string; description: string }
> = {
  UNSPECIFIED: {
    label: "GST Basis Needed",
    shortLabel: "GST Basis Needed",
    description:
      "Select whether the contract value excludes or includes GST before confirming settlement or closing.",
  },
  EXCLUSIVE_OF_TAX: {
    label: "Exclusive of GST",
    shortLabel: "Excl. GST",
    description: "Contract value is pre-tax; GST is billed on top of the contract value.",
  },
  INCLUSIVE_OF_TAX: {
    label: "Inclusive of GST",
    shortLabel: "Incl. GST",
    description: "Contract value includes GST; total invoiced amount is compared directly.",
  },
};

export const MILESTONE_STATUS_META: Record<
  MilestoneStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Pending",
    className: "bg-muted text-muted-foreground border-border/50",
  },
  IN_PROGRESS: {
    label: "In Progress",
    className: "bg-info/15 text-info border-info/25",
  },
  BLOCKED: {
    label: "Blocked",
    className: "bg-destructive/15 text-destructive border-destructive/25",
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-success/15 text-success border-success/25",
  },
};

export const ALLOWED_PROJECT_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  NOT_STARTED: ["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD", "COMPLETED", "CANCELLED"],
  IN_PROGRESS: ["CLIENT_REVIEW", "ON_HOLD", "COMPLETED", "CANCELLED"],
  CLIENT_REVIEW: ["IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"],
  ON_HOLD: ["NOT_STARTED", "IN_PROGRESS", "CLIENT_REVIEW", "COMPLETED", "CANCELLED"],
  COMPLETED: ["IN_PROGRESS", "CLIENT_REVIEW"],
  CLOSED: [],
  CANCELLED: ["NOT_STARTED"],
};

export function toMoneyNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Computes safe payment progress percentage for a project.
 * Returns null when GST tax basis is UNSPECIFIED so ambiguous balances are never shown as settled.
 */
export function getPaymentProgressPercent(
  financials: ProjectFinancialSummary | null | undefined
): number | null {
  if (!financials || financials.taxBasisAmbiguous) return null;
  const contract = toMoneyNumber(financials.contractValue);
  if (contract <= 0) {
    return financials.isSettled ? 100 : 0;
  }
  const remaining = financials.remainingContractAmount;
  if (remaining === null) return null;
  const pct = ((contract - toMoneyNumber(remaining)) / contract) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function formatActivityAction(action: string): string {
  return action
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
