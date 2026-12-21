"use client";

import { useState, useMemo, useCallback } from "react";
import { useTasks } from "@/shared/hooks/use-crm";
import { useAuth } from "@/features/auth/components/auth-provider";
import { TaskType } from "@/shared/types/task";
import { getOrgAvatarColor } from "@/shared/utils/avatar-colors";
import { toast } from "sonner";

export type TaskStatusFilter =
  | "ALL"
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "BLOCKED"
  | "OVERDUE"
  | "CANCELLED";

export type TaskPriorityFilter = "ALL" | "HIGH" | "MEDIUM" | "LOW";

export interface TaskSortConfig {
  key: string;
  direction: "asc" | "desc";
}

export function isTaskOverdue(task: TaskType): boolean {
  if (task.status === "COMPLETED" || task.status === "CANCELLED") return false;
  if (task.isOverdue) return true;
  if (!task.dueDate) return false;
  const due = new Date(task.dueDate).getTime();
  return !isNaN(due) && due < Date.now();
}

export function formatDate(dateStr?: string | null): { date: string; time: string } {
  if (!dateStr) return { date: "—", time: "" };
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return { date: dateStr, time: "" };
  const date = d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const time = d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return { date, time };
}

export function getTaskColor(title: string) {
  return getOrgAvatarColor(title);
}

export interface UseTasksDataReturn {
  // Raw and query states
  data: ReturnType<typeof useTasks>["data"];
  safeTasks: TaskType[];
  isLoading: boolean;
  isInitialLoading: boolean;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;

  // Search
  search: string;
  setSearch: (value: string) => void;

  // Filters
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  priorityFilter: string;
  setPriorityFilter: (value: string) => void;
  hasActiveFilters: boolean;
  handleClearFilters: () => void;

  // Sorting
  sortConfig: TaskSortConfig | null;
  setSort: (key: string, dir: "asc" | "desc" | null) => void;

  // Pagination
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  rowsPerPage: number;
  setRowsPerPage: (value: number) => void;
  totalPages: number;
  goToFirstPage: () => void;
  goToPreviousPage: () => void;
  goToNextPage: () => void;
  goToLastPage: () => void;

  // Selection
  selectedTaskIds: string[];
  setSelectedTaskIds: React.Dispatch<React.SetStateAction<string[]>>;
  isAllCurrentPageSelected: boolean;
  toggleSelectAllCurrentPage: () => void;
  toggleSelectTask: (taskId: string) => void;

  // Datasets
  filteredTasks: TaskType[];
  paginatedTasks: TaskType[];
  totalTasks: number;

  // Actions & Helpers
  exportCSV: () => void;
  isTaskOverdue: (task: TaskType) => boolean;
  formatDate: (dateStr?: string | null) => { date: string; time: string };
  getTaskColor: (title: string) => ReturnType<typeof getOrgAvatarColor>;
}

/**
 * Hook to manage task list data, filtering, sorting, pagination, selection, and CSV export.
 */
export function useTasksData(): UseTasksDataReturn {
  const { isHydrated, isAuthenticated, isInitializing } = useAuth();

  // Filter & search state
  const [statusFilter, setStatusFilterState] = useState("ALL");
  const [priorityFilter, setPriorityFilterState] = useState("ALL");
  const [search, setSearchState] = useState("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPageState] = useState(10);
  const [sortConfig, setSortConfig] = useState<TaskSortConfig | null>(null);

  const queryParams = useMemo(() => {
    const params: Record<string, string | number | boolean> = {
      page: currentPage,
      limit: rowsPerPage,
    };
    if (search.trim()) {
      params.search = search.trim();
    }
    if (statusFilter && statusFilter !== "ALL") {
      params.status = statusFilter.toLowerCase();
    }
    if (priorityFilter && priorityFilter !== "ALL") {
      params.priority = priorityFilter.toLowerCase();
    }
    if (sortConfig) {
      params.sortBy = sortConfig.key;
      params.sortOrder = sortConfig.direction;
    }
    return params;
  }, [currentPage, rowsPerPage, search, statusFilter, priorityFilter, sortConfig]);

  const { data, isLoading: loading, isPending, isError, error, refetch } = useTasks(queryParams);

  const safeTasks = useMemo(
    () => (Array.isArray(data?.tasks) ? (data.tasks as TaskType[]) : []),
    [data]
  );

  const isInitialLoading =
    !data && (loading || isPending || !isHydrated || !isAuthenticated || isInitializing);

  const setSearch = useCallback((val: string) => {
    setSearchState(val);
    setCurrentPage(1);
  }, []);

  const setStatusFilter = useCallback((val: string) => {
    setStatusFilterState(val);
    setCurrentPage(1);
  }, []);

  const setPriorityFilter = useCallback((val: string) => {
    setPriorityFilterState(val);
    setCurrentPage(1);
  }, []);

  const setSort = useCallback((key: string, dir: "asc" | "desc" | null) => {
    setSortConfig(dir === null ? null : { key, direction: dir });
  }, []);

  const setRowsPerPage = useCallback((v: number) => {
    setRowsPerPageState(v);
    setCurrentPage(1);
  }, []);

  // Server-side filtered and paginated tasks
  const filteredTasks = safeTasks;
  const paginatedTasks = safeTasks;
  const totalTasks = data?.pagination?.total ?? safeTasks.length;
  const totalPages = data?.pagination?.totalPages ?? Math.max(1, Math.ceil(totalTasks / rowsPerPage));

  // Pagination navigation helpers
  const goToFirstPage = useCallback(() => setCurrentPage(1), []);
  const goToPreviousPage = useCallback(
    () => setCurrentPage((p) => Math.max(1, p - 1)),
    []
  );
  const goToNextPage = useCallback(
    () => setCurrentPage((p) => Math.min(totalPages, p + 1)),
    [totalPages]
  );
  const goToLastPage = useCallback(
    () => setCurrentPage(totalPages),
    [totalPages]
  );

  // Selection helpers
  const isAllCurrentPageSelected = useMemo(() => {
    return (
      paginatedTasks.length > 0 &&
      paginatedTasks.every((t) => selectedTaskIds.includes(t.id))
    );
  }, [paginatedTasks, selectedTaskIds]);

  const toggleSelectAllCurrentPage = useCallback(() => {
    if (isAllCurrentPageSelected) {
      const pageIds = new Set(paginatedTasks.map((t) => t.id));
      setSelectedTaskIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedTaskIds((prev) =>
        Array.from(new Set([...prev, ...paginatedTasks.map((t) => t.id)]))
      );
    }
  }, [isAllCurrentPageSelected, paginatedTasks]);

  const toggleSelectTask = useCallback((taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId]
    );
  }, []);

  // Filter actions
  const hasActiveFilters =
    statusFilter !== "ALL" || priorityFilter !== "ALL" || search.trim().length > 0;

  const handleClearFilters = useCallback(() => {
    setStatusFilterState("ALL");
    setPriorityFilterState("ALL");
    setSearchState("");
    setCurrentPage(1);
  }, []);

  // CSV Export
  const exportCSV = useCallback(() => {
    if (safeTasks.length === 0) {
      toast.error("No tasks available to export.");
      return;
    }
    const headers = [
      "ID",
      "Title",
      "Status",
      "Priority",
      "Due Date",
      "Assignee",
      "Related Record",
      "Created At",
    ];
    const rows = safeTasks.map((t: TaskType) => {
      const relatedName =
        t.relatedLead?.name ||
        t.relatedCustomer?.name ||
        t.relatedQuotation?.title ||
        "";
      return [
        t.id,
        `"${(t.title || "").replace(/"/g, '""')}"`,
        t.status || "PENDING",
        t.priority || "MEDIUM",
        t.dueDate || "",
        `"${(t.assignedTo?.name || "").replace(/"/g, '""')}"`,
        `"${relatedName.replace(/"/g, '""')}"`,
        t.createdAt || "",
      ];
    });
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `crm_simpluxe_tasks_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Tasks exported successfully.");
  }, [safeTasks]);

  return {
    data,
    safeTasks,
    isLoading: loading,
    isInitialLoading,
    isPending,
    isError,
    error,
    refetch,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    priorityFilter,
    setPriorityFilter,
    hasActiveFilters,
    handleClearFilters,
    sortConfig,
    setSort,
    currentPage,
    setCurrentPage,
    rowsPerPage,
    setRowsPerPage,
    totalPages,
    goToFirstPage,
    goToPreviousPage,
    goToNextPage,
    goToLastPage,
    selectedTaskIds,
    setSelectedTaskIds,
    isAllCurrentPageSelected,
    toggleSelectAllCurrentPage,
    toggleSelectTask,
    filteredTasks,
    paginatedTasks,
    totalTasks,
    exportCSV,
    isTaskOverdue,
    formatDate,
    getTaskColor,
  };
}
