"use client";

import { Loader2, LogOut, RotateCcw, X } from "lucide-react";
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
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

export function DemoRevokeDialog({
  open,
  onOpenChange,
  isPending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isPending: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke all demo sessions?</AlertDialogTitle>
          <AlertDialogDescription>
            All existing demo access tokens and active sessions will be invalidated immediately. The demo user will need to sign in again. Owner sessions are never affected.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            <X aria-hidden="true" />
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            disabled={isPending}
            className="gap-2"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut aria-hidden="true" />
            )}
            Revoke Sessions
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DemoResetDialog({
  open,
  onOpenChange,
  confirmText,
  setConfirmText,
  isPending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  confirmText: string;
  setConfirmText: (value: string) => void;
  isPending: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reset demo workspace data?</AlertDialogTitle>
          <AlertDialogDescription>
            This replaces all CRM records inside the isolated demo workspace with the original fictional dataset. Production data, demo credentials, and workspace membership are preserved.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1.5 py-1">
          <Label htmlFor="demo-reset-confirm" className="text-xs font-medium text-foreground">
            Type <span className="font-mono font-semibold">RESET</span> to confirm
          </Label>
          <Input
            id="demo-reset-confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            autoComplete="off"
            disabled={isPending}
            className="h-9 text-sm font-mono"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            <X aria-hidden="true" />
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={confirmText !== "RESET" || isPending}
            onClick={(e) => {
              e.preventDefault();
              if (confirmText === "RESET") {
                onConfirm();
              }
            }}
            className="gap-2"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw aria-hidden="true" />
            )}
            Reset Data
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
