"use client";

import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import React, { useState } from "react";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { DateInput } from "@/shared/ui/date-picker";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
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
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState } from "@/shared/components/EmptyState";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { useCurrency } from "@/shared/hooks/use-currency";
import {
  useCreateMilestone,
  useDeleteMilestone,
  useProjectMilestones,
  useUpdateMilestone,
} from "@/shared/hooks/use-projects";
import type {
  MilestoneStatus,
  ProjectMilestone,
  ProjectRecord,
} from "@/shared/types/project";
import { MilestoneStatusBadge } from "./ProjectBadges";
import {
  formatShortDate,
  toDateInputValue,
  toMoneyNumber,
} from "../utils/project-display";

interface ProjectMilestonesTabProps {
  project: ProjectRecord;
  enabled: boolean;
  canViewFinancials: boolean;
  canManage: boolean;
}

export function ProjectMilestonesTab({
  project,
  enabled,
  canViewFinancials,
  canManage,
}: ProjectMilestonesTabProps) {
  const { formatCurrency } = useCurrency();
  const isClosed = project.status === "CLOSED";
  const allowMutations = canManage && !isClosed;

  const { data, isPending: milestonesPending, isError, refetch } = useProjectMilestones(project.id, enabled);
  const createMutation = useCreateMilestone(project.id);
  const updateMutation = useUpdateMilestone(project.id);
  const deleteMutation = useDeleteMilestone(project.id);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectMilestone | null>(null);
  const [deleting, setDeleting] = useState<ProjectMilestone | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("0");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<MilestoneStatus>("PENDING");

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setDescription("");
    setAmount("0");
    setDueDate("");
    setStatus("PENDING");
    setDialogOpen(true);
  };

  const openEdit = (m: ProjectMilestone) => {
    setEditing(m);
    setTitle(m.title);
    setDescription(m.description || "");
    setAmount(m.amount ?? "0");
    setDueDate(toDateInputValue(m.dueDate));
    setStatus(m.status);
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          milestoneId: editing.id,
          payload: {
            title: title.trim(),
            description: description.trim() || null,
            dueDate: dueDate || null,
            status,
            ...(canViewFinancials ? { amount: amount || "0" } : {}),
          },
        });
      } else {
        await createMutation.mutateAsync({
          title: title.trim(),
          description: description.trim() || null,
          dueDate: dueDate || null,
          status,
          ...(canViewFinancials ? { amount: amount || "0" } : {}),
        });
      }
      setDialogOpen(false);
    } catch {
      // Handled via toast
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;
  const rows = data ?? project.milestones ?? [];

  if (isError && !data) {
    return <PageErrorState title="Could not load project milestones" onRetry={() => void refetch()} className="min-h-0 p-2" />;
  }

  if (milestonesPending) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Milestones</h3>
          <p className="text-xs text-muted-foreground">
            All milestones must be completed before closing this project.
          </p>
        </div>
        {allowMutations && rows.length > 0 && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="size-4 mr-1.5" />
            Add Milestone
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState size="sm"
          title="No milestones added"
          description="Break delivery into trackable milestones to monitor progress and closure readiness."
          primaryAction={
            allowMutations
              ? { label: "Add milestone", icon: Plus, onClick: openCreate }
              : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {rows.map((m) => (
            <div
              key={m.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-sm text-foreground">{m.title}</p>
                  <MilestoneStatusBadge status={m.status} />
                </div>
                {m.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {m.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-0.5">
                  <span>Due: {formatShortDate(m.dueDate)}</span>
                  {canViewFinancials && (
                    <span className="font-medium text-foreground tabular-nums">
                      {formatCurrency(toMoneyNumber(m.amount), project.currency)}
                    </span>
                  )}
                </div>
              </div>

              {allowMutations && (
                <div className="flex items-center gap-2 shrink-0">
                  <Select
                    value={m.status}
                    onValueChange={(next) =>
                      updateMutation.mutate({
                        milestoneId: m.id,
                        payload: { status: next as MilestoneStatus },
                      })
                    }
                    disabled={updateMutation.isPending}
                  >
                    <SelectTrigger className="w-32 h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PENDING">Pending</SelectItem>
                      <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                      <SelectItem value="BLOCKED">Blocked</SelectItem>
                      <SelectItem value="COMPLETED">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => openEdit(m)}
                    aria-label={`Edit ${m.title}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-destructive hover:text-destructive"
                    onClick={() => setDeleting(m)}
                    aria-label={`Delete ${m.title}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Milestone Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(next) => !isPending && setDialogOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Milestone" : "Add Milestone"}</DialogTitle>
            <DialogDescription>
              Track a key deliverable and its due date for this project.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ms-title" required>Title</Label>
              <Input
                id="ms-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter milestone name"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ms-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as MilestoneStatus)}
                >
                  <SelectTrigger id="ms-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PENDING">Pending</SelectItem>
                    <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                    <SelectItem value="BLOCKED">Blocked</SelectItem>
                    <SelectItem value="COMPLETED">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-due">Due Date</Label>
                <DateInput
                  id="ms-due"
                  value={dueDate}
                  onChange={setDueDate}
                />
              </div>
            </div>

            {canViewFinancials && (
              <div className="space-y-1.5">
                <Label htmlFor="ms-amount">Milestone Value ({project.currency})</Label>
                <Input
                  id="ms-amount"
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="ms-desc">Description</Label>
              <Textarea
                id="ms-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isPending}
              >
                <X className="w-4 h-4" />
                Cancel
              </Button>
              <FormSubmitButton
                iconName={editing ? "check" : "plus"}
                isDirty={title.trim().length > 0}
                isPending={isPending}
                loadingText={editing ? "Saving..." : "Adding..."}
                disabled={isPending}
              >
                {editing ? "Save Changes" : "Add Milestone"}
              </FormSubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete milestone?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove <span className="font-semibold">{deleting?.title}</span> from the project.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}><X aria-hidden="true" />Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleting) return;
                await deleteMutation.mutateAsync(deleting.id);
                setDeleting(null);
              }}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
