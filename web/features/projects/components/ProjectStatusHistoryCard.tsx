"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Skeleton } from "@/shared/ui/skeleton";
import { useProjectActivity } from "@/shared/hooks/use-projects";
import {
  computeProjectStatusHistory,
  formatStatusDuration,
  type ProjectStatusStageSummary,
} from "@/shared/lib/project-status-history";
import { cn } from "@/shared/lib/utils";
import type { ProjectRecord, ProjectStatus } from "@/shared/types/project";
import { formatShortDate, PROJECT_STATUS_META } from "../utils/project-display";

const DEFAULT_VISIBLE_ENTRIES = 4;

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function getStatusDotStyles(status: ProjectStatus): { dot: string; halo: string } {
  switch (status) {
    case "IN_PROGRESS":
      return { dot: "bg-sky-500", halo: "bg-sky-500/20" };
    case "CLIENT_REVIEW":
      return { dot: "bg-violet-500", halo: "bg-violet-500/20" };
    case "COMPLETED":
    case "CLOSED":
      return { dot: "bg-emerald-500", halo: "bg-emerald-500/20" };
    case "ON_HOLD":
      return { dot: "bg-amber-500", halo: "bg-amber-500/20" };
    case "CANCELLED":
      return { dot: "bg-rose-500", halo: "bg-rose-500/20" };
    case "NOT_STARTED":
    default:
      return { dot: "bg-slate-400", halo: "bg-slate-400/20" };
  }
}

function StatusDot({ status }: { status: ProjectStatus }) {
  const styles = getStatusDotStyles(status);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full",
        styles.halo
      )}
    >
      <span className={cn("size-2 rounded-full", styles.dot)} />
    </span>
  );
}

function StageSummaryRow({
  status,
  summary,
}: {
  status: ProjectStatus;
  summary: ProjectStatusStageSummary | undefined;
}) {
  const meta = PROJECT_STATUS_META[status];
  const hasVisited = Boolean(summary && summary.visitCount > 0);
  const isCurrent = Boolean(summary?.isCurrent);

  return (
    <div className="grid grid-cols-[minmax(120px,1.4fr)_minmax(68px,0.9fr)_minmax(64px,0.8fr)_auto] items-center gap-3 py-3 first:pt-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <StatusDot status={status} />
        <span className="text-sm font-semibold text-foreground truncate">
          {meta.label}
        </span>
      </div>

      <span className="text-xs text-muted-foreground tabular-nums">
        {hasVisited
          ? `${summary!.visitCount} ${summary!.visitCount === 1 ? "time" : "times"}`
          : "—"}
      </span>

      <span
        className="text-sm font-bold text-foreground tabular-nums"
        title={
          hasVisited
            ? `First: ${formatDateTimeShort(summary!.firstEnteredAt)} · Last: ${formatDateTimeShort(summary!.lastEnteredAt)}`
            : "Not entered yet"
        }
      >
        {hasVisited ? formatStatusDuration(summary!.totalDurationMs) : "—"}
      </span>

      <div className="w-16 flex justify-end">
        {isCurrent && (
          <span className="inline-flex items-center rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            Active
          </span>
        )}
      </div>
    </div>
  );
}

export function ProjectStatusHistoryCard({
  project,
}: {
  project: ProjectRecord;
}) {
  const { data: events, isPending, isError, refetch } = useProjectActivity(project.id);
  const [expanded, setExpanded] = useState(false);

  const history = useMemo(() => {
    if (!events) return null;
    return computeProjectStatusHistory(events, {
      status: project.status,
      createdAt: project.createdAt,
    });
  }, [events, project.status, project.createdAt]);

  const entries = history?.entries ?? [];
  const hasMore = entries.length > DEFAULT_VISIBLE_ENTRIES;
  const visibleEntries = expanded ? entries : entries.slice(0, DEFAULT_VISIBLE_ENTRIES);

  return (
    <Card className="h-full overflow-hidden shadow-xs flex flex-col">
      <CardHeader className="px-5 sm:px-6 pt-5 pb-3 flex flex-row flex-wrap items-baseline justify-between gap-2 space-y-0">
        <CardTitle className="text-base font-semibold tracking-tight text-foreground">
          Project activity
        </CardTitle>

        {history && (
          <div className="flex items-center gap-2.5 text-xs text-muted-foreground tabular-nums">
            <span>
              Status history ·{" "}
              <span className="font-semibold text-foreground">{entries.length}</span>
            </span>
            <span className="text-border">|</span>
            <span>
              Total time{" "}
              <span className="font-semibold text-foreground">
                {formatStatusDuration(history.totalTrackedMs)}
              </span>
            </span>
          </div>
        )}
      </CardHeader>

      <CardContent className="px-5 sm:px-6 pb-5 pt-1 flex-1 flex flex-col gap-4">
        {isPending && (
          <div className="space-y-3" aria-label="Loading project activity">
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-9 w-full rounded-md" />
            <div className="border-t border-border/60 pt-3 space-y-2.5">
              <Skeleton className="h-10 w-full rounded-md" />
              <Skeleton className="h-10 w-full rounded-md" />
            </div>
          </div>
        )}

        {isError && !isPending && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3.5 flex items-center justify-between gap-3 text-xs">
            <p className="font-medium text-destructive">
              Unable to load project activity.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs shrink-0"
              onClick={() => refetch()}
            >
              <RefreshCw className="size-3 mr-1" />
              Retry
            </Button>
          </div>
        )}

        {!isPending && !isError && history && (
          <>
            {/* Key Stage Summary Rows: In Progress & Client Review */}
            <div className="divide-y divide-border/50 border-b border-border/60 pb-1">
              <StageSummaryRow
                status="IN_PROGRESS"
                summary={history.byStatus.IN_PROGRESS}
              />
              <StageSummaryRow
                status="CLIENT_REVIEW"
                summary={history.byStatus.CLIENT_REVIEW}
              />
            </div>

            {/* Activity Timeline Rows */}
            <div className="space-y-2 flex-1">
              <p className="text-xs font-medium text-muted-foreground">
                Activity timeline
              </p>

              <ul className="divide-y divide-border/40">
                {visibleEntries.map((entry) => {
                  const meta = PROJECT_STATUS_META[entry.status];
                  return (
                    <li
                      key={entry.id}
                      className="grid grid-cols-[minmax(115px,1.2fr)_1fr_auto] items-center gap-3 py-2.5 first:pt-1"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StatusDot status={entry.status} />
                        <span className="text-sm font-semibold text-foreground truncate">
                          {meta.label}
                        </span>
                      </div>

                      <div className="min-w-0 text-xs text-muted-foreground leading-snug">
                        <p className="truncate">
                          <span title={formatDateTimeShort(entry.enteredAt)}>
                            {formatShortDate(entry.enteredAt)}
                          </span>
                          {" → "}
                          {entry.isCurrent ? (
                            <span className="font-semibold text-foreground">Now</span>
                          ) : (
                            <span title={formatDateTimeShort(entry.exitedAt)}>
                              {formatShortDate(entry.exitedAt)}
                            </span>
                          )}
                        </p>
                        {(entry.user?.name || entry.user?.email || entry.reason) && (
                          <p className="truncate text-[11px]">
                            {(entry.user?.name || entry.user?.email) && (
                              <>
                                Changed by{" "}
                                <span className="font-medium text-foreground">
                                  {entry.user.name || entry.user.email}
                                </span>
                              </>
                            )}
                            {entry.reason && (
                              <span className="italic ml-1">
                                &ldquo;{entry.reason}&rdquo;
                              </span>
                            )}
                          </p>
                        )}
                      </div>

                      <span
                        className="text-xs font-bold text-foreground tabular-nums text-right shrink-0"
                        title={
                          entry.isCurrent
                            ? "Elapsed time in current stage"
                            : "Time spent in this stage"
                        }
                      >
                        {formatStatusDuration(entry.durationMs)}
                      </span>
                    </li>
                  );
                })}
              </ul>

              {hasMore && (
                <div className="pt-1 border-t border-border/50">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full h-8 text-xs font-medium text-muted-foreground hover:text-foreground"
                    onClick={() => setExpanded((prev) => !prev)}
                  >
                    {expanded ? (
                      <>
                        <ChevronUp className="size-3.5 mr-1" />
                        Show less
                      </>
                    ) : (
                      <>
                        <ChevronDown className="size-3.5 mr-1" />
                        Show all {entries.length} entries
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
