import * as React from "react";
import { Badge } from "@/shared/ui/badge";
import { cn } from "@/shared/lib/utils";

const SOURCE_STYLE_MAP: Record<string, string> = {
  direct: "bg-slate-100 text-slate-700 border-slate-300",
  referral: "bg-teal-50 text-teal-700 border-teal-200",
  website: "bg-sky-50 text-sky-700 border-sky-200",
  google: "bg-red-50 text-red-700 border-red-200",
  whatsapp: "bg-emerald-50 text-emerald-700 border-emerald-200",
  facebook: "bg-blue-50 text-blue-700 border-blue-200",
  instagram: "bg-pink-50 text-pink-700 border-pink-200",
  "paid ads": "bg-amber-50 text-amber-800 border-amber-200",
  other: "bg-violet-50 text-violet-700 border-violet-200",
};

const DEFAULT_SOURCE_STYLE =
  "bg-muted text-muted-foreground border-border/50";

export function getLeadSourceBadgeClass(source?: string | null): string {
  if (!source) return DEFAULT_SOURCE_STYLE;
  return SOURCE_STYLE_MAP[source.trim().toLowerCase()] ?? DEFAULT_SOURCE_STYLE;
}

export function LeadSourceBadge({
  source,
  className,
}: {
  source?: string | null;
  className?: string;
}) {
  const label = source?.trim();
  if (!label) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        getLeadSourceBadgeClass(label),
        className
      )}
    >
      {label}
    </Badge>
  );
}
