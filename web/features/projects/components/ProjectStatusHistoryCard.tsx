"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Pencil, RefreshCw, Save, Trash2, X } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { DateInput } from "@/shared/ui/date-picker";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";
import { Textarea } from "@/shared/ui/textarea";
import {
  useDeleteProjectActivityEvent,
  useProjectActivity,
  useUpdateProjectActivityEvent,
} from "@/shared/hooks/use-projects";
import {
  computeProjectStatusHistory,
  formatStatusDuration,
  type ProjectStatusHistoryEntry,
  type ProjectStatusStageSummary,
} from "@/shared/lib/project-status-history";
import { cn } from "@/shared/lib/utils";
import type { ProjectRecord, ProjectStatus } from "@/shared/types/project";
import { formatShortDate, PROJECT_STATUS_META } from "../utils/project-display";

const DEFAULT_VISIBLE_ENTRIES = 4;
const PRIMARY_SUMMARY_STATUSES: ProjectStatus[] = ["IN_PROGRESS", "CLIENT_REVIEW"];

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

function toDateInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTodayDateInputValue(): string {
  return toDateInputValue(new Date().toISOString());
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
          <span className="inline-flex items-center rounded-md bg-emerald-500/12 px-2 py-0.5 crm-type-caption font-semibold text-emerald-700 dark:text-emerald-400">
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
  const { hasPermission } = useAuth();
  const { data: events, isPending, isError, refetch } = useProjectActivity(project.id);
  const updateMutation = useUpdateProjectActivityEvent(project.id);
  const deleteMutation = useDeleteProjectActivityEvent(project.id);
  const [expanded, setExpanded] = useState(false);

  const [editingEntry, setEditingEntry] = useState<ProjectStatusHistoryEntry | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<ProjectStatusHistoryEntry | null>(null);

  const canEditActivity =
    project.status !== "CLOSED" &&
    (hasPermission(PERMISSIONS.PROJECTS_TRANSITION) ||
      hasPermission(PERMISSIONS.PROJECTS_UPDATE));

  const history = useMemo(() => {
    if (!events) return null;
    return computeProjectStatusHistory(events, {
      status: project.status,
      createdAt: project.createdAt,
    });
  }, [events, project.status, project.createdAt]);

  // Always show In Progress & Client Review first, plus any other visited stages
  // so summary rows never hide time included in Total time.
  const summaryStatuses = useMemo(() => {
    if (!history) return PRIMARY_SUMMARY_STATUSES;
    const extras = (Object.keys(history.byStatus) as ProjectStatus[]).filter(
      (s) => !PRIMARY_SUMMARY_STATUSES.includes(s) && (history.byStatus[s]?.visitCount ?? 0) > 0
    );
    return [...PRIMARY_SUMMARY_STATUSES, ...extras];
  }, [history]);

  const entries = history?.entries ?? [];
  const hasMore = entries.length > DEFAULT_VISIBLE_ENTRIES;
  const visibleEntries = expanded ? entries : entries.slice(0, DEFAULT_VISIBLE_ENTRIES);

  function openEditDialog(entry: ProjectStatusHistoryEntry) {
    setEditingEntry(entry);
    setEditDate(toDateInputValue(entry.enteredAt));
    setEditReason(entry.reason ?? "");
    setEditError(null);
  }

  function closeEditDialog() {
    if (updateMutation.isPending) return;
    setEditingEntry(null);
    setEditError(null);
  }

  function closeDeleteDialog() {
    if (deleteMutation.isPending) return;
    setDeletingEntry(null);
  }

  function handleConfirmDelete() {
    if (!deletingEntry) return;
    deleteMutation.mutate(deletingEntry.id, {
      onSuccess: () => {
        setDeletingEntry(null);
      },
    });
  }

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEntry) return;
    if (!editDate.trim()) {
      setEditError("Please select a date.");
      return;
    }
    const today = getTodayDateInputValue();
    if (today && editDate > today) {
      setEditError("Activity date cannot be in the future.");
      return;
    }
    setEditError(null);
    updateMutation.mutate(
      {
        eventId: editingEntry.id,
        payload: {
          effectiveDate: editDate,
          reason: editReason.trim() || null,
        },
      },
      {
        onSuccess: () => {
          setEditingEntry(null);
        },
      }
    );
  }

  return (
    <>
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
                  {entries.length === 0 ? "0h" : formatStatusDuration(history.totalTrackedMs)}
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
              {/* Stage Summary Rows */}
              <div className="divide-y divide-border/50 border-b border-border/60 pb-1">
                {summaryStatuses.map((status) => (
                  <StageSummaryRow
                    key={status}
                    status={status}
                    summary={history.byStatus[status]}
                  />
                ))}
              </div>

              {/* Activity Timeline Rows */}
              <div className="space-y-2 flex-1">
                <p className="text-xs font-medium text-muted-foreground">
                  Activity timeline
                </p>

                {visibleEntries.length === 0 ? (
                  <p className="py-3 text-xs text-muted-foreground">
                    No activity recorded yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-border/40">
                    {visibleEntries.map((entry) => {
                    const meta = PROJECT_STATUS_META[entry.status];
                    return (
                      <li
                        key={entry.id}
                        className="group grid grid-cols-[minmax(115px,1.2fr)_1fr_auto] items-center gap-3 py-2.5 first:pt-1"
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
                          {entry.reason && (
                            <p className="truncate crm-type-caption italic">
                              &ldquo;{entry.reason}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 justify-end shrink-0">
                          <span
                            className="text-xs font-bold text-foreground tabular-nums text-right"
                            title={
                              entry.isCurrent
                                ? "Elapsed time in current stage"
                                : "Time spent in this stage"
                            }
                          >
                            {formatStatusDuration(entry.durationMs)}
                          </span>

                          {canEditActivity && entry.isEditable && (
                            <div className="flex items-center gap-0.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-6 text-muted-foreground hover:text-foreground"
                                aria-label={`Edit ${meta.label} entry`}
                                title="Edit date or note"
                                onClick={() => openEditDialog(entry)}
                              >
                                <Pencil className="size-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-6 text-muted-foreground hover:text-destructive"
                                aria-label={`Delete ${meta.label} entry`}
                                title="Delete entry"
                                onClick={() => setDeletingEntry(entry)}
                              >
                                <Trash2 className="size-3" />
                              </Button>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                  </ul>
                )}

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

      <Dialog open={Boolean(editingEntry)} onOpenChange={(open) => !open && closeEditDialog()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit activity entry</DialogTitle>
            <DialogDescription>
              Adjust the start date or note for this stage. Timeline durations and totals recalculate automatically.
            </DialogDescription>
          </DialogHeader>

          {editingEntry && (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2">
                <StatusDot status={editingEntry.status} />
                <span className="text-sm font-semibold text-foreground">
                  {PROJECT_STATUS_META[editingEntry.status].label}
                </span>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="activity-effective-date">Stage start date</Label>
                <DateInput
                  id="activity-effective-date"
                  value={editDate}
                  max={getTodayDateInputValue()}
                  onChange={(value) => {
                    setEditDate(value);
                    if (editError) setEditError(null);
                  }}
                  required
                />
                {editError && (
                  <p className="text-xs text-destructive" role="alert">
                    {editError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="activity-reason">Note (optional)</Label>
                <Textarea
                  id="activity-reason"
                  rows={3}
                  maxLength={500}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Add context for this status change..."
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeEditDialog}
                  disabled={updateMutation.isPending}
                >
                  <X className="size-4" aria-hidden="true" />
                  Cancel
                </Button>
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="size-4" aria-hidden="true" />
                  )}
                  Save Changes
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deletingEntry)}
        onOpenChange={(open) => !open && closeDeleteDialog()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete activity entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove this status history entry. Timeline durations and totals will recalculate automatically. The project&apos;s current status will not be changed.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deletingEntry && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/40 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <StatusDot status={deletingEntry.status} />
                <span className="text-sm font-semibold text-foreground truncate">
                  {PROJECT_STATUS_META[deletingEntry.status].label}
                </span>
              </div>
              <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                {formatShortDate(deletingEntry.enteredAt)}
                {" → "}
                {deletingEntry.isCurrent ? "Now" : formatShortDate(deletingEntry.exitedAt)}
              </span>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              <X className="size-4" aria-hidden="true" />
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                handleConfirmDelete();
              }}
            >
              {deleteMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              Delete Entry
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
