"use client";

import { CRMDeleteDialog } from "@/shared/components/crm/CRMDeleteDialog";
import type { TaskStatusDef, TaskTypeDef } from "../../constants/task-settings.constants";

export function TaskSettingsDeleteDialogs({
  typeToDelete,
  setTypeToDelete,
  getTypeUsageCount,
  onConfirmDeleteType,
  statusToDelete,
  setStatusToDelete,
  getStatusUsageCount,
  onConfirmDeleteStatus,
}: {
  typeToDelete: TaskTypeDef | null;
  setTypeToDelete: (value: TaskTypeDef | null) => void;
  getTypeUsageCount: (name: string) => number;
  onConfirmDeleteType: () => void;
  statusToDelete: TaskStatusDef | null;
  setStatusToDelete: (value: TaskStatusDef | null) => void;
  getStatusUsageCount: (key: string) => number;
  onConfirmDeleteStatus: () => void;
}) {
  return (
    <>
      <CRMDeleteDialog
        isOpen={Boolean(typeToDelete)}
        onOpenChange={(open) => !open && setTypeToDelete(null)}
        title="Delete Task Type"
        itemName="Task Type"
        description={
          <>
            Are you sure you want to delete the custom task type{" "}
            <strong className="font-semibold text-foreground">&quot;{typeToDelete?.name}&quot;</strong>?
            {(!typeToDelete || getTypeUsageCount(typeToDelete.name) === 0) && (
              <span className="block mt-1">
                This action is permanent and removes the option from creation dialogs.
              </span>
            )}
          </>
        }
        warningText={
          typeToDelete && getTypeUsageCount(typeToDelete.name) > 0 ? (
            <span className="font-medium text-amber-600">
              Warning: This task type is actively referenced by {getTypeUsageCount(typeToDelete.name)} task(s). Deleting it may cause data inconsistencies. Consider deactivating instead.
            </span>
          ) : undefined
        }
        confirmLabel="Delete Task Type"
        onConfirm={onConfirmDeleteType}
      />

      <CRMDeleteDialog
        isOpen={Boolean(statusToDelete)}
        onOpenChange={(open) => !open && setStatusToDelete(null)}
        title="Delete Task Status"
        itemName="Task Status"
        description={
          <>
            Are you sure you want to delete status{" "}
            <strong className="font-semibold text-foreground">&quot;{statusToDelete?.name}&quot;</strong>?
            {(!statusToDelete || getStatusUsageCount(statusToDelete.key) === 0) && (
              <span className="block mt-1">This action cannot be undone.</span>
            )}
          </>
        }
        warningText={
          statusToDelete && getStatusUsageCount(statusToDelete.key) > 0 ? (
            <span className="font-medium text-amber-600">
              Warning: This status is actively assigned to {getStatusUsageCount(statusToDelete.key)} task(s). Deletion is blocked to prevent data corruption.
            </span>
          ) : undefined
        }
        confirmLabel="Delete Status"
        onConfirm={onConfirmDeleteStatus}
      />
    </>
  );
}
