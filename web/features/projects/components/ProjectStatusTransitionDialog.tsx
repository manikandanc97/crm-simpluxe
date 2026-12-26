"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  CircleDashed,
  Eye,
  Loader2,
  PauseCircle,
  PlayCircle,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { DateInput } from "@/shared/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import type { ProjectStatus } from "@/shared/types/project";
import { PROJECT_STATUS_META } from "../utils/project-display";

function todayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDialogCopy(status: ProjectStatus): {
  title: string;
  dateLabel: string;
  confirmLabel: string;
  description: string;
  icon: LucideIcon;
  iconClassName: string;
} {
  switch (status) {
    case "COMPLETED":
      return {
        title: "Complete Project",
        dateLabel: "Completion Date",
        confirmLabel: "Mark Completed",
        description: "Select the date this project was completed.",
        icon: CheckCircle2,
        iconClassName: "text-emerald-600 dark:text-emerald-400",
      };
    case "CLIENT_REVIEW":
      return {
        title: "Move to Client Review",
        dateLabel: "Client Review Date",
        confirmLabel: "Move to Client Review",
        description: "Select the date this project entered client review.",
        icon: Eye,
        iconClassName: "text-violet-600 dark:text-violet-400",
      };
    case "IN_PROGRESS":
      return {
        title: "Mark In Progress",
        dateLabel: "Start / Resume Date",
        confirmLabel: "Mark In Progress",
        description: "Select the date work started or resumed.",
        icon: PlayCircle,
        iconClassName: "text-blue-600 dark:text-blue-400",
      };
    case "ON_HOLD":
      return {
        title: "Put On Hold",
        dateLabel: "On Hold Date",
        confirmLabel: "Put On Hold",
        description: "Select the date this project was placed on hold.",
        icon: PauseCircle,
        iconClassName: "text-amber-600 dark:text-amber-400",
      };
    case "CANCELLED":
      return {
        title: "Cancel Project",
        dateLabel: "Cancellation Date",
        confirmLabel: "Cancel Project",
        description: "Select the date this project was cancelled.",
        icon: XCircle,
        iconClassName: "text-destructive",
      };
    case "NOT_STARTED":
    default:
      return {
        title: `Change to ${PROJECT_STATUS_META[status]?.label ?? status}`,
        dateLabel: "Effective Date",
        confirmLabel: "Update Status",
        description: "Select the effective date for this status change.",
        icon: CircleDashed,
        iconClassName: "text-slate-600 dark:text-slate-400",
      };
  }
}

function TransitionFormContent({
  targetStatus,
  projectName,
  isPending,
  onCancel,
  onConfirm,
}: {
  targetStatus: ProjectStatus;
  projectName: string;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: (payload: {
    status: ProjectStatus;
    effectiveDate: string;
    reason?: string;
    deliveredAt?: string;
  }) => void;
}) {
  const [selectedDate, setSelectedDate] = useState(todayDateInput);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const copy = getDialogCopy(targetStatus);
  const StatusIcon = copy.icon;
  const isDestructive = targetStatus === "CANCELLED";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate) {
      setError("Please select a date.");
      return;
    }

    const parsed = new Date(`${selectedDate}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) {
      setError("Please enter a valid date.");
      return;
    }

    const iso = parsed.toISOString();
    onConfirm({
      status: targetStatus,
      effectiveDate: iso,
      ...(targetStatus === "COMPLETED" ? { deliveredAt: iso } : {}),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <StatusIcon className={`size-4 shrink-0 ${copy.iconClassName}`} aria-hidden="true" />
          {copy.title}
        </DialogTitle>
        <DialogDescription>
          {copy.description}{" "}
          <span className="font-medium text-foreground">{projectName}</span>
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="project-status-date">{copy.dateLabel}</Label>
          <DateInput
            id="project-status-date"
            value={selectedDate}
            onChange={(val) => {
              setSelectedDate(val);
              if (error) setError("");
            }}
          />
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-status-reason">
            Note <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Textarea
            id="project-status-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Add a brief note for the activity timeline…"
            rows={2}
            maxLength={1000}
          />
        </div>
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={onCancel}
        >
          <X className="w-4 h-4" aria-hidden="true" />
          Cancel
        </Button>
        <Button
          type="submit"
          variant={isDestructive ? "destructive" : "default"}
          disabled={isPending || !selectedDate}
        >
          {isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <StatusIcon className="w-4 h-4" aria-hidden="true" />
          )}
          {copy.confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ProjectStatusTransitionDialog({
  open,
  targetStatus,
  projectName,
  isPending,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  targetStatus: ProjectStatus | null;
  projectName: string;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payload: {
    status: ProjectStatus;
    effectiveDate: string;
    reason?: string;
    deliveredAt?: string;
  }) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        {...(!(open && targetStatus) ? { "aria-describedby": undefined } : {})}
        className="sm:max-w-md"
      >
        {open && targetStatus && (
          <TransitionFormContent
            key={targetStatus}
            targetStatus={targetStatus}
            projectName={projectName}
            isPending={isPending}
            onCancel={() => onOpenChange(false)}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
