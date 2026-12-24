"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, RotateCcw, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { useCloseProject, useReopenProject } from "@/shared/hooks/use-projects";
import { useCurrency } from "@/shared/hooks/use-currency";
import type { ProjectRecord } from "@/shared/types/project";
import { toMoneyNumber } from "../utils/project-display";

interface ClosureBlocker {
  id: string;
  label: string;
  hint: string;
  resolved: boolean;
}

export function CloseProjectDialog({
  open,
  onOpenChange,
  project,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectRecord;
}) {
  const { formatCurrency } = useCurrency();
  const closeMutation = useCloseProject(project.id);
  const [reason, setReason] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);

  const blockers = useMemo<ClosureBlocker[]>(() => {
    const fin = project.financials;
    const milestones = project.milestones ?? [];
    const incompleteMilestones = milestones.filter(
      (m) => m.status !== "COMPLETED"
    ).length;

    const list: ClosureBlocker[] = [
      {
        id: "delivery",
        label: "Delivery completed",
        hint: "Project status must be Completed with a delivery date set.",
        resolved: project.status === "COMPLETED" && Boolean(project.deliveredAt),
      },
      {
        id: "milestones",
        label: "All milestones completed",
        hint:
          incompleteMilestones > 0
            ? `${incompleteMilestones} milestone(s) are still incomplete.`
            : "Every milestone is marked completed.",
        resolved: incompleteMilestones === 0,
      },
    ];

    if (fin) {
      list.push(
        {
          id: "taxBasis",
          label: "GST tax basis specified",
          hint: "Select Exclusive of GST or Inclusive of GST before closing.",
          resolved: !fin.taxBasisAmbiguous,
        },
        {
          id: "drafts",
          label: "No draft invoices remaining",
          hint:
            fin.draftInvoiceCount > 0
              ? `${fin.draftInvoiceCount} draft invoice(s) must be issued, cancelled, or deleted.`
              : "No draft invoices found.",
          resolved: fin.draftInvoiceCount === 0,
        },
        {
          id: "outstanding",
          label: "No outstanding invoice balances",
          hint:
            fin.outstandingInvoiceCount > 0 ||
            toMoneyNumber(fin.outstandingAmount) > 0
              ? `${formatCurrency(toMoneyNumber(fin.outstandingAmount), fin.currency)} remains unpaid across ${fin.outstandingInvoiceCount} invoice(s).`
              : "All issued invoices are paid.",
          resolved:
            fin.outstandingInvoiceCount === 0 &&
            toMoneyNumber(fin.outstandingAmount) <= 0,
        },
        {
          id: "settled",
          label: "Full contract value billed & settled",
          hint: fin.taxBasisAmbiguous
            ? "Cannot verify settlement while GST basis is unspecified."
            : fin.isSettled
            ? "Contract value is fully billed and settled."
            : "Ensure unbilled and remaining contract amounts are zero.",
          resolved: fin.isSettled,
        }
      );
    }

    return list;
  }, [project, formatCurrency]);

  const hasBlockers = blockers.some((b) => !b.resolved);

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    try {
      await closeMutation.mutateAsync({
        reason: reason.trim() || undefined,
      });
      setReason("");
      onOpenChange(false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ||
        (err instanceof Error ? err.message : "Failed to close project.");
      setServerError(msg);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!closeMutation.isPending) {
          setServerError(null);
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="size-4 text-primary" />
            Close Project
          </DialogTitle>
          <DialogDescription>
            Closing locks financial records, milestones, and contract terms for{" "}
            <span className="font-semibold text-foreground">{project.name}</span>.
            All backend checks must pass.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleClose} className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Closure Readiness Checklist
            </p>
            <div className="rounded-lg border border-border divide-y divide-border/70">
              {blockers.map((b) => (
                <div
                  key={b.id}
                  className="flex items-start gap-2.5 px-3 py-2.5 text-sm"
                >
                  {b.resolved ? (
                    <CheckCircle2 className="size-4 text-emerald-600 mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="size-4 text-amber-600 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`font-medium text-xs sm:text-sm ${
                        b.resolved
                          ? "text-foreground"
                          : "text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {b.label}
                    </p>
                    <p className="text-xs text-muted-foreground">{b.hint}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {serverError && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {serverError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="close-reason">Closure Note (Optional)</Label>
            <Textarea
              id="close-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Summary of handover or sign-off reference"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={closeMutation.isPending}
            >
              <X className="w-4 h-4" />
              Cancel
            </Button>
            <FormSubmitButton
              iconName={"lock"}
              isDirty={!hasBlockers}
              isPending={closeMutation.isPending}
              loadingText="Closing..."
              disabled={closeMutation.isPending || hasBlockers}
            >
              Close Project
            </FormSubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReopenProjectDialog({
  open,
  onOpenChange,
  project,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectRecord;
}) {
  const reopenMutation = useReopenProject(project.id);
  const [reason, setReason] = useState("");
  const [targetStatus, setTargetStatus] = useState<"COMPLETED" | "IN_PROGRESS">(
    "IN_PROGRESS"
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setValidationError("A reason is required to reopen a closed project.");
      return;
    }
    setValidationError(null);
    try {
      await reopenMutation.mutateAsync({
        reason: trimmed,
        targetStatus,
      });
      setReason("");
      onOpenChange(false);
    } catch {
      // Handled via toast
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!reopenMutation.isPending) {
          setValidationError(null);
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="size-4 text-primary" />
            Reopen Closed Project
          </DialogTitle>
          <DialogDescription>
            This action is logged in the audit trail. Provide a clear reason for
            reopening{" "}
            <span className="font-semibold text-foreground">{project.name}</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reopen-status">Target Status</Label>
            <Select
              value={targetStatus}
              onValueChange={(v) =>
                setTargetStatus(v as "COMPLETED" | "IN_PROGRESS")
              }
            >
              <SelectTrigger id="reopen-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                <SelectItem value="COMPLETED">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reopen-reason" required>Reason</Label>
            <Textarea
              id="reopen-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Explain why this closed project needs to be reopened"
              required
            />
            {validationError && (
              <p className="text-xs text-destructive">{validationError}</p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={reopenMutation.isPending}
            >
              <X className="w-4 h-4" />
              Cancel
            </Button>
            <FormSubmitButton
              iconName={"refresh"}
              isDirty={reason.trim().length > 0}
              isPending={reopenMutation.isPending}
              loadingText="Reopening..."
              disabled={reopenMutation.isPending}
            >
              Reopen Project
            </FormSubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
