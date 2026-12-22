"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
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
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskType | null>(null);

  const { data, isLoading, refetch } = useTasks(
    { projectId: project.id, limit: 50 },
    { enabled }
  );

  const tasks = (data?.tasks ?? []) as TaskType[];

  if (isLoading) {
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
        <Button
          size="sm"
          onClick={() => {
            setSelectedTask(null);
            setModalOpen(true);
          }}
        >
          <Plus className="size-4 mr-1.5" />
          New Task
        </Button>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          module="tasks"
          title="No tasks linked to this project"
          description="Create tasks assigned to your team to track project deliverables."
          primaryAction={{
            label: "New Task",
            onClick: () => {
              setSelectedTask(null);
              setModalOpen(true);
            },
          }}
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
