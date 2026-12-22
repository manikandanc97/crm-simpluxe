"use client";

import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import React from "react";
import { Activity, CalendarClock, Clock, CreditCard, RotateCcw } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState } from "@/shared/components/EmptyState";
import { useProjectActivity } from "@/shared/hooks/use-projects";
import { formatActivityAction } from "../utils/project-display";

interface ProjectActivityTabProps {
  projectId: string;
  enabled: boolean;
}

export function ProjectActivityTab({
  projectId,
  enabled,
}: ProjectActivityTabProps) {
  const { data, isPending, isError, refetch } = useProjectActivity(projectId, enabled);

  if (isError && !data) {
    return <PageErrorState title="Could not load project activity" onRetry={() => void refetch()} className="min-h-0 p-2" />;
  }

  if (isPending) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  const rows = data ?? [];

  if (rows.length === 0) {
    return (
      <EmptyState size="sm"
        icon={Activity}
        title="No activity recorded yet"
        description="Status changes, milestone updates, closure/reopen events, and financial audit logs appear here."
      />
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card divide-y divide-border/70">
      {rows.map((ev) => (
        <div key={ev.id} className="flex items-start gap-3 p-4">
          <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0 mt-0.5">
            <ActivityIcon action={ev.action} />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="outline" className="text-[11px] font-medium">
                {formatActivityAction(ev.action)}
              </Badge>
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {formatActivityDateTime(ev.createdAt)}
              </span>
            </div>
            {ev.description && (
              <p className="text-sm text-foreground">{ev.description}</p>
            )}
            <ActivityMetadata metadata={ev.metadata} />
            {ev.user && (
              <p className="text-xs text-muted-foreground">
                By {ev.user.name || ev.user.email}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function ActivityIcon({ action }: { action: string }) {
  if (action.startsWith("PAYMENT_SCHEDULE_")) return <CalendarClock className="size-4" />;
  if (action === "PAYMENT_REVERSED") return <RotateCcw className="size-4" />;
  if (action.startsWith("PAYMENT_")) return <CreditCard className="size-4" />;
  return <Clock className="size-4" />;
}

function ActivityMetadata({ metadata }: { metadata: Record<string, unknown> | null }) {
  if (!metadata) return null;
  const lines: string[] = [];
  const changed = Array.isArray(metadata.changedFields) ? metadata.changedFields.filter((x): x is string => typeof x === "string") : [];
  if (changed.includes("amount") && typeof metadata.previousAmount === "string" && typeof metadata.updatedAmount === "string") lines.push(`Amount: ${metadata.previousAmount} → ${metadata.updatedAmount}`);
  if (changed.includes("dueDate")) lines.push(`Due date: ${displayDate(metadata.previousDueDate)} → ${displayDate(metadata.updatedDueDate)}`);
  if (typeof metadata.reason === "string" && metadata.reason.trim()) lines.push(`Reason: ${metadata.reason}`);
  if (!lines.length) return null;
  return <div className="space-y-0.5 text-xs text-muted-foreground">{lines.map((line) => <p key={line}>{line}</p>)}</div>;
}

function displayDate(value: unknown) {
  if (typeof value !== "string" || !value) return "None";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(date);
}

function formatActivityDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
