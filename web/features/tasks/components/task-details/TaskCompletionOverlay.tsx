"use client";

import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Textarea } from "@/shared/ui/textarea";

export function TaskCompletionOverlay({
  completionNote,
  setCompletionNote,
  isCompleting,
  onCancel,
  onConfirm,
}: {
  completionNote: string;
  setCompletionNote: (value: string) => void;
  isCompleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm rounded-xl border border-border/80 bg-card p-5 shadow-elevated relative animate-in fade-in zoom-in-95 duration-200 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-foreground">Complete Task</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Add an optional note about what was accomplished.
          </p>
        </div>
        <Textarea
          placeholder="What was done? (Optional)"
          value={completionNote}
          onChange={(e) => setCompletionNote(e.target.value)}
          className="min-h-[80px] text-xs resize-none"
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="h-8 text-xs font-semibold"
          >
            <X className="w-3.5 h-3.5" />
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isCompleting}
            onClick={onConfirm}
            className="h-8 text-xs font-semibold gap-1.5"
          >
            {isCompleting ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Check aria-hidden="true" />
            )}
            Confirm Completion
          </Button>
        </div>
      </div>
    </div>
  );
}
