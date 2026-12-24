"use client";

import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { useAuth } from "@/features/auth/components/auth-provider";
import React, { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState } from "@/shared/components/EmptyState";
import { TaskModal } from "@/features/tasks/components/TaskModal";
import { useTasks } from "@/shared/hooks/crm/use-tasks";
import type { ProjectRecord } from "@/shared/types/project";
import type { TaskType } from "@/shared/types/task";
import { formatShortDate } from "../utils/project-display";

interface ProjectTasksTabProps {
  project: ProjectRecord;
  enabled: boolean;
}

export function ProjectTasksTab({ project, enabled }: ProjectTasksTabProps) {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission(PERMISSIONS.TASKS_CREATE);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskType | null>(null);

  const { data, isPending, isError, refetch } = useTasks(
    { projectId: project.id, limit: 50 },
    { enabled }
  );

  const tasks = (data?.tasks ?? []) as TaskType[];
  const openCreate = () => {
    setSelectedTask(null);
    setModalOpen(true);
  };

  if (isError && !data) {
    return <PageErrorState title="Could not load project tasks" onRetry={() => void refetch()} className="min-h-0 p-2" />;
  }

  if (isPending) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Project Tasks</h3>
          <p className="text-xs text-muted-foreground">
            Tasks linked to this project reuse the shared CRM task workflow.
          </p>
        </div>
        {canCreate && tasks.length > 0 && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="size-4 mr-1.5" />
            New Task
          </Button>
        )}
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          size="sm"
          title="No tasks linked to this project"
          description="Create tasks assigned to your team to track project deliverables."
          primaryAction={canCreate ? { label: "New task", onClick: openCreate, icon: Plus } : undefined}
        />
      ) : (
        <div className="space-y-2.5">
          {tasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => {
                setSelectedTask(task);
                setModalOpen(true);
              }}
              className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border bg-card p-3.5 hover:border-primary/40 transition-colors"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold text-sm text-foreground truncate">
                  {task.title}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>Due: {formatShortDate(task.dueDate)}</span>
                  {task.assignedTo?.name && <span>Assignee: {task.assignedTo.name}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant="outline" className="text-xs">
                  {task.priority}
                </Badge>
                <Badge variant="secondary" className="text-xs">
                  {task.status}
                </Badge>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground self-end sm:self-auto" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      <TaskModal
        isOpen={modalOpen}
        task={selectedTask}
        initialProjectId={project.id}
        onClose={() => {
          setModalOpen(false);
          setSelectedTask(null);
        }}
        onSuccess={() => refetch()}
      />
    </div>
  );
}
