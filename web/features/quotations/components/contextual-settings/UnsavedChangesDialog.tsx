"use client";

import { AlertTriangle, Pencil, Undo2 } from "lucide-react";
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

export function UnsavedChangesDialog({
  open,
  onOpenChange,
  onDiscard,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base font-bold flex items-center gap-2">
            <AlertTriangle className="size-4 text-amber-500" />
            Discard Unsaved Changes?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-xs text-muted-foreground">
            You have unsaved changes. If you close now, your edits will be discarded.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="text-xs font-semibold h-8.5">
            <Pencil aria-hidden="true" />
            Keep Editing
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onDiscard}
            className="text-xs font-semibold h-8.5 bg-destructive hover:bg-destructive/90 text-destructive-foreground"
          >
            <Undo2 aria-hidden="true" />
            Discard &amp; Close
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
