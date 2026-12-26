"use client";

import React, { useMemo } from "react";
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  Pencil,
  Eye,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { CRMDataTable, CRMDataTableColumn } from "@/shared/components/crm/CRMDataTable";
import {
  SortDirection,
} from "@/shared/components/DataTableColumnHeader";
import { StatusBadge, StatusVariant } from "@/shared/components/StatusBadge";
import { CRMActionMenu } from "@/shared/components/crm/CRMActionMenu";
import { Checkbox } from "@/shared/ui/checkbox";
import { cn } from "@/shared/lib/utils";
import { TaskType } from "@/shared/types/task";
import { TaskSortConfig } from "@/features/tasks/hooks/use-tasks-data";

// ─── Status & Priority Variant Mapping ───────────────────────────────────────
const TASK_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  BLOCKED: "Blocked",
  OVERDUE: "Overdue",
  CANCELLED: "Cancelled",
};

const TASK_PRIORITY_LABELS: Record<string, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

function formatEnumLabel(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getTaskStatusLabel(status?: string): string {
  const key = status?.toUpperCase() || "PENDING";
  return TASK_STATUS_LABELS[key] ?? formatEnumLabel(key);
}

export function getPriorityLabel(priority?: string): string {
  const key = priority?.toUpperCase() || "MEDIUM";
  return TASK_PRIORITY_LABELS[key] ?? formatEnumLabel(key);
}

export function getTaskStatusVariant(status?: string): StatusVariant {
  switch (status?.toUpperCase()) {
    case "COMPLETED":
      return "success";
    case "IN_PROGRESS":
      return "info";
    case "PENDING":
      return "warning";
    case "BLOCKED":
    case "OVERDUE":
      return "destructive";
    case "CANCELLED":
      return "neutral";
    default:
      return "neutral";
  }
}

export function getPriorityVariant(priority?: string): StatusVariant {
  switch (priority?.toUpperCase()) {
    case "URGENT":
    case "HIGH":
      return "destructive";
    case "MEDIUM":
      return "warning";
    case "LOW":
      return "info";
    default:
      return "neutral";
  }
}

// ─── Props Interface ─────────────────────────────────────────────────────────
export interface TasksDataTableProps {
  paginatedTasks: TaskType[];
  isInitialLoading: boolean;
  selectedTaskIds: string[];
  setSelectedTaskIds: React.Dispatch<React.SetStateAction<string[]>>;
  sortConfig: TaskSortConfig | null;
  setSort: (key: string, dir: "asc" | "desc" | null) => void;
  hasActiveFilters: boolean;
  emptyPage: boolean;
  search: string;
  handleClearFilters: () => void;
  isTaskOverdue: (task: TaskType) => boolean;
  formatDate: (dateStr?: string | null) => { date: string; time: string };
  getTaskColor: (title: string) => { bg: string; text: string; border: string };
  togglingTaskId: string | null;
  onSelectTask: (task: TaskType) => void;
  onEditTask: (task: TaskType) => void;
  onToggleComplete: (task: TaskType) => void;
  onScheduleMeeting: (task: TaskType) => void;
  onDeleteTask: (task: TaskType) => void;
  onCreateTask: () => void;
}

// ─── Component ───────────────────────────────────────────────────────────────
export function TasksDataTable({
  paginatedTasks,
  isInitialLoading,
  selectedTaskIds,
  setSelectedTaskIds,
  sortConfig,
  setSort,
  hasActiveFilters,
  emptyPage,
  search,
  handleClearFilters,
  isTaskOverdue,
  formatDate,
  getTaskColor,
  togglingTaskId,
  onSelectTask,
  onEditTask,
  onToggleComplete,
  onScheduleMeeting,
  onDeleteTask,
}: TasksDataTableProps) {
  // Current page selection state
  const allPageSelected =
    paginatedTasks.length > 0 &&
    paginatedTasks.every((t) => selectedTaskIds.includes(t.id));

  const somePageSelected =
    !allPageSelected &&
    paginatedTasks.some((t) => selectedTaskIds.includes(t.id));

  const masterChecked: boolean | "indeterminate" = allPageSelected
    ? true
    : somePageSelected
    ? "indeterminate"
    : false;

  // Sorting helpers
  const sortDirection = useMemo(
    () => (key: string) =>
      sortConfig?.key === key ? (sortConfig.direction as SortDirection) : null,
    [sortConfig]
  );

  const cellPy = "py-2.5";

  const avatarDimensions = "h-10 w-10 text-sm rounded-lg";

  const columns = useMemo<CRMDataTableColumn<TaskType>[]>(() => {
    return [
      // 1. Master Checkbox
      {
        loadingVariant: "checkbox",
        header: (
          <div className="flex items-center justify-center">
            <Checkbox
              checked={masterChecked}
              onCheckedChange={(checked) => {
                if (checked) {
                  setSelectedTaskIds((prev) =>
                    Array.from(new Set([...prev, ...paginatedTasks.map((t) => t.id)]))
                  );
                } else {
                  const pageIds = new Set(paginatedTasks.map((t) => t.id));
                  setSelectedTaskIds((prev) => prev.filter((id) => !pageIds.has(id)));
                }
              }}
              aria-label="Select all tasks on this page"
              className="mx-auto"
            />
          </div>
        ),
        cell: (task) => {
          const isSelected = selectedTaskIds.includes(task.id);
          return (
            <div
              className="flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <Checkbox
                checked={isSelected}
                onCheckedChange={() => {
                  setSelectedTaskIds((prev) =>
                    prev.includes(task.id)
                      ? prev.filter((id) => id !== task.id)
                      : [...prev, task.id]
                  );
                }}
                aria-label={`Select task ${task.title || "Untitled Task"}`}
                className="mx-auto"
              />
            </div>
          );
        },
        className: cn("w-12 px-4 text-center", cellPy),
        headerClassName: "w-12 px-4 py-2.5 text-center",
        align: "center",
      },

      // 2. Task Name & Avatar
      {
        loadingVariant: "avatar",
        header: "Task",
        sortable: true,
        sortDirection: sortDirection("title"),
        onSort: (dir) => setSort("title", dir),
        cell: (task) => {
          const color = getTaskColor(task.title || "Task");
          return (
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={cn(
                  "flex items-center justify-center font-bold shadow-xs border shrink-0",
                  avatarDimensions,
                  color.bg,
                  color.text,
                  color.border
                )}
              >
                {task.title ? task.title.charAt(0).toUpperCase() : "T"}
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTask(task);
                  }}
                  className={cn(
                    "font-bold text-sm text-foreground hover:text-primary transition-colors cursor-pointer truncate block text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xs",
                    task.status === "COMPLETED" && "line-through text-muted-foreground"
                  )}
                >
                  {task.title || "Untitled Task"}
                </button>
                <p className="text-xs text-muted-foreground truncate">
                  {task.description ||
                    (task.tags && task.tags.length > 0
                      ? task.tags.join(", ")
                      : "No description")}
                </p>
              </div>
            </div>
          );
        },
        className: cn("min-w-[240px] px-4 font-medium overflow-hidden", cellPy),
      },

      // 3. Status
      {
        header: "Status",
        sortable: true,
        sortDirection: sortDirection("status"),
        onSort: (dir) => setSort("status", dir),
        cell: (task) => (
          <StatusBadge
            status={getTaskStatusLabel(task.status)}
            variant={getTaskStatusVariant(task.status)}
          />
        ),
        className: cn("w-32 px-4", cellPy),
      },

      // 4. Priority
      {
        header: "Priority",
        sortable: true,
        sortDirection: sortDirection("priority"),
        onSort: (dir) => setSort("priority", dir),
        cell: (task) => (
          <StatusBadge
            status={getPriorityLabel(task.priority)}
            variant={getPriorityVariant(task.priority)}
          />
        ),
        className: cn("w-28 px-4", cellPy),
      },

      // 5. Due Date
      {
        header: "Due Date",
        sortable: true,
        sortDirection: sortDirection("dueDate"),
        onSort: (dir) => setSort("dueDate", dir),
        cell: (task) => {
          const { date } = formatDate(task.dueDate);
          const overdue = isTaskOverdue(task);
          return (
            <div className="flex items-center gap-1.5 text-foreground">
              <Calendar
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  overdue ? "text-destructive" : "text-muted-foreground"
                )}
              />
              <div>
                <p
                  className={cn(
                    "text-xs font-semibold",
                    overdue && "text-destructive font-bold"
                  )}
                >
                  {date}
                </p>
                {overdue && (
                  <span className="text-[10px] font-bold text-destructive uppercase tracking-tight">
                    Overdue
                  </span>
                )}
              </div>
            </div>
          );
        },
        className: cn("w-36 px-4", cellPy),
      },

      // 6. Actions
      {
        header: <span className="sr-only">Actions</span>,
        align: "right",
        cell: (task) => (
          <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-end">
            <CRMActionMenu
              triggerOrientation="vertical"
              aria-label={`Actions for ${task.title || "task"}`}
              items={[
                {
                  label: "View Details",
                  icon: Eye,
                  onClick: () => onSelectTask(task),
                },
                {
                  label: "Edit Task",
                  icon: Pencil,
                  onClick: () => onEditTask(task),
                },
                {
                  label:
                    task.status === "COMPLETED"
                      ? "Reopen Task"
                      : "Mark Complete",
                  icon:
                    task.status === "COMPLETED" ? RotateCcw : CheckCircle2,
                  disabled: togglingTaskId === task.id,
                  onClick: () => onToggleComplete(task),
                },
                {
                  label: "Schedule Meeting",
                  icon: Calendar,
                  onClick: () => onScheduleMeeting(task),
                },
                {
                  label: "Delete Task",
                  icon: Trash2,
                  variant: "destructive",
                  separatorBefore: true,
                  onClick: () => onDeleteTask(task),
                },
              ]}
            />
          </div>
        ),
        className: cn("w-16 px-4 text-right", cellPy),
        headerClassName: "w-16 px-4 py-2.5 text-right",
      },
    ];
  }, [
    masterChecked,
    paginatedTasks,
    selectedTaskIds,
    setSelectedTaskIds,
    sortDirection,
    setSort,
    getTaskColor,
    formatDate,
    isTaskOverdue,
    onSelectTask,
    onEditTask,
    togglingTaskId,
    onToggleComplete,
    onScheduleMeeting,
    onDeleteTask,
    cellPy,
    avatarDimensions,
  ]);

  return (
    <CRMDataTable
      data={paginatedTasks}
      columns={columns}
      isLoading={isInitialLoading}
      onRowClick={(task) => onSelectTask(task)}
      hasPagination={false}
      rowClassName={(task) =>
        cn(
          "group hover:bg-muted/30 transition-colors",
          selectedTaskIds.includes(task.id) && "bg-primary/[0.04]"
        )
      }
      emptyPage={emptyPage}
      emptyIcon={CheckSquare}
      emptyTitle="No tasks yet"
      emptyCriteria={search.trim() ? "search" : hasActiveFilters ? "filter" : undefined}
      onResetEmptyCriteria={handleClearFilters}
      emptyDescription="Tasks assigned to you or your team appear here."
    />
  );
}
