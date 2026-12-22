"use client";

import React from "react";
import { FormModal } from "@/shared/components/crm/FormModal";
import type { ProjectRecord } from "@/shared/types/project";
import { ProjectForm } from "./ProjectForm";

interface ProjectFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: ProjectRecord | null;
  canEditFinancials?: boolean;
  onSuccess?: (project: ProjectRecord) => void;
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  project,
  canEditFinancials = true,
  onSuccess,
}: ProjectFormDialogProps) {
  const isEdit = Boolean(project);

  return (
    <FormModal
      title={isEdit ? "Edit Project" : "Create Project"}
      description={
        isEdit
          ? "Set the work type, status, and GST basis."
          : "Create a delivery project linked to an existing CRM deal."
      }
      open={open}
      onOpenChange={onOpenChange}
      size={isEdit ? "md" : "lg"}
    >
      <ProjectForm
        key={project?.id ?? (open ? "create-open" : "create-closed")}
        project={project}
        canEditFinancials={canEditFinancials}
        onSuccess={(saved) => {
          onSuccess?.(saved);
          onOpenChange(false);
        }}
        onCancel={() => onOpenChange(false)}
      />
    </FormModal>
  );
}
