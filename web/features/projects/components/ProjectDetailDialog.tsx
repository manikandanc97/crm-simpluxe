"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/shared/ui/dialog";
import { ProjectDetailClient } from "./ProjectDetailClient";

interface ProjectDetailDialogProps {
  projectId: string | null;
  onOpenChange: (open: boolean) => void;
  initialTab?: "overview" | "payments";
}

export function ProjectDetailDialog({
  projectId,
  onOpenChange,
  initialTab = "overview",
}: ProjectDetailDialogProps) {
  return (
    <Dialog open={Boolean(projectId)} onOpenChange={onOpenChange}>
      <DialogContent className="flex flex-col h-[92dvh] max-h-[92dvh] w-[calc(100%-1.5rem)] sm:w-[calc(100%-3rem)] sm:max-w-5xl lg:max-w-6xl gap-0 overflow-hidden bg-background p-0 border-border/80 shadow-elevated rounded-2xl">
        <DialogTitle className="sr-only">Project Details</DialogTitle>
        <DialogDescription className="sr-only">
          View and manage project overview and payments.
        </DialogDescription>
        <div className="min-h-0 flex-1 overflow-hidden">
          {projectId && <ProjectDetailClient projectId={projectId} initialTab={initialTab} inModal />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
