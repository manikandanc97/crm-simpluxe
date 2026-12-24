"use client";

import { useState, useMemo, useCallback } from "react";
import { useInvoices } from "@/shared/hooks/use-invoices";
import { useAuth } from "@/features/auth/components/auth-provider";
import { getOrgAvatarColor } from "@/shared/utils/avatar-colors";
import type { InvoiceType } from "@/shared/types/invoice";
import { toast } from "sonner";

export type InvoiceStatusFilter =
  | "ALL"
  | "DRAFT"
  | "SENT"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "CANCELLED";

export interface InvoiceSortConfig {
  key: string;
  direction: "asc" | "desc";
}

export function getInvoiceColor(name: string) {
  return getOrgAvatarColor(name || "Invoice");
}

export interface UseInvoicesDataReturn {
  // Query state
  data: ReturnType<typeof useInvoices>["data"];
  rawInvoices: InvoiceType[];
  isLoading: boolean;
  isInitialLoading: boolean;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;

  // Search
  search: string;
  setSearch: (value: string) => void;

  // Filter
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  hasActiveFilters: boolean;
  handleClearFilters: () => void;

  // Sorting
  sortConfig: InvoiceSortConfig | null;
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
  selectedInvoiceIds: string[];
  setSelectedInvoiceIds: React.Dispatch<React.SetStateAction<string[]>>;
  isAllCurrentPageSelected: boolean;
  toggleSelectAllCurrentPage: () => void;
  toggleSelectInvoice: (invoiceId: string) => void;

  // Data sets
  filteredInvoices: InvoiceType[];
  paginatedInvoices: InvoiceType[];
  totalInvoices: number;

  // Actions & Helpers
  exportCSV: () => void;
  getInvoiceColor: (name: string) => ReturnType<typeof getOrgAvatarColor>;
}

/**
 * Hook to manage invoice list data derivation, filtering, sorting, pagination, selection, and CSV export.
 */
export function useInvoicesData(): UseInvoicesDataReturn {
  const { isHydrated, isAuthenticated, isInitializing } = useAuth();
  const { data, isLoading: loading, isPending, isError, error, refetch } = useInvoices();

  const rawInvoices = useMemo(
    () => (Array.isArray(data?.invoices) ? (data.invoices as InvoiceType[]) : []),
    [data]
  );

  const isInitialLoading =
    !data && (loading || isPending || !isHydrated || !isAuthenticated || isInitializing);

  // Filter & search state
  const [statusFilter, setStatusFilterState] = useState("ALL");
  const [search, setSearchState] = useState("");
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPageState] = useState(10);
  const [sortConfig, setSortConfig] = useState<InvoiceSortConfig | null>(null);

  const setSearch = useCallback((val: string) => {
    setSearchState(val);
    setCurrentPage(1);
  }, []);

  const setStatusFilter = useCallback((val: string) => {
    setStatusFilterState(val);
    setCurrentPage(1);
  }, []);

  const setSort = useCallback((key: string, dir: "asc" | "desc" | null) => {
    setSortConfig(dir === null ? null : { key, direction: dir });
  }, []);

  const setRowsPerPage = useCallback((v: number) => {
    setRowsPerPageState(v);
    setCurrentPage(1);
  }, []);

  // Filter and sort logic
  const filteredInvoices = useMemo(() => {
    return rawInvoices
      .filter((inv: InvoiceType) => {
        const clientName =
          inv.company?.name || inv.customer?.company || inv.customer?.name || "";
        const projectName = inv.project?.name || "";
        const matchSearch =
          search.trim() === "" ||
          (inv.invoiceNumber && inv.invoiceNumber.toLowerCase().includes(search.toLowerCase())) ||
          clientName.toLowerCase().includes(search.toLowerCase()) ||
          projectName.toLowerCase().includes(search.toLowerCase());

        const matchStatus =
          statusFilter === "ALL" ||
          inv.status?.toUpperCase() === statusFilter.toUpperCase() ||
          inv.paymentStatus?.toUpperCase() === statusFilter.toUpperCase() ||
          inv.lifecycleStatus?.toUpperCase() === statusFilter.toUpperCase();

        return matchSearch && matchStatus;
      })
      .sort((a: InvoiceType, b: InvoiceType) => {
        if (!sortConfig) return 0;
        const dir = sortConfig.direction === "asc" ? 1 : -1;

        if (sortConfig.key === "invoiceNumber") {
          return (a.invoiceNumber || "").localeCompare(b.invoiceNumber || "") * dir;
        }
        if (sortConfig.key === "client") {
          const nameA = a.company?.name || a.customer?.company || a.customer?.name || "";
          const nameB = b.company?.name || b.customer?.company || b.customer?.name || "";
          return nameA.localeCompare(nameB) * dir;
        }
        if (sortConfig.key === "project") {
          return (a.project?.name || "").localeCompare(b.project?.name || "") * dir;
        }
        if (sortConfig.key === "invoiceDate") {
          const dateA = a.invoiceDate ? new Date(a.invoiceDate).getTime() : 0;
          const dateB = b.invoiceDate ? new Date(b.invoiceDate).getTime() : 0;
          return (dateA - dateB) * dir;
        }
        if (sortConfig.key === "dueDate") {
          const dateA = a.dueDate ? new Date(a.dueDate).getTime() : 0;
          const dateB = b.dueDate ? new Date(b.dueDate).getTime() : 0;
          return (dateA - dateB) * dir;
        }
        if (sortConfig.key === "totalAmount") {
          return ((a.totalAmount || a.amount || 0) - (b.totalAmount || b.amount || 0)) * dir;
        }
        if (sortConfig.key === "paidAmount") {
          return ((a.paidAmount || 0) - (b.paidAmount || 0)) * dir;
        }
        if (sortConfig.key === "balanceAmount") {
          return ((a.balanceAmount || 0) - (b.balanceAmount || 0)) * dir;
        }
        if (sortConfig.key === "status") {
          return (a.status || "").localeCompare(b.status || "") * dir;
        }
        return 0;
      });
  }, [rawInvoices, search, statusFilter, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / rowsPerPage));
  const paginatedInvoices = useMemo(() => {
    return filteredInvoices.slice(
      (currentPage - 1) * rowsPerPage,
      currentPage * rowsPerPage
    );
  }, [filteredInvoices, currentPage, rowsPerPage]);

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
      paginatedInvoices.length > 0 &&
      paginatedInvoices.every((inv: InvoiceType) => selectedInvoiceIds.includes(inv.id))
    );
  }, [paginatedInvoices, selectedInvoiceIds]);

  const toggleSelectAllCurrentPage = useCallback(() => {
    if (isAllCurrentPageSelected) {
      const pageIds = new Set(paginatedInvoices.map((inv: InvoiceType) => inv.id));
      setSelectedInvoiceIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedInvoiceIds((prev) =>
        Array.from(new Set([...prev, ...paginatedInvoices.map((inv: InvoiceType) => inv.id)]))
      );
    }
  }, [isAllCurrentPageSelected, paginatedInvoices]);

  const toggleSelectInvoice = useCallback((invoiceId: string) => {
    setSelectedInvoiceIds((prev) =>
      prev.includes(invoiceId)
        ? prev.filter((id) => id !== invoiceId)
        : [...prev, invoiceId]
    );
  }, []);

  // Filter actions
  const hasActiveFilters = statusFilter !== "ALL" || search.trim().length > 0;

  const handleClearFilters = useCallback(() => {
    setStatusFilterState("ALL");
    setSearchState("");
    setCurrentPage(1);
  }, []);

  // CSV Export
  const exportCSV = useCallback(() => {
    if (rawInvoices.length === 0) {
      toast.error("No invoices available to export.");
      return;
    }
    const headers = [
      "Invoice Number",
      "Customer",
      "Project",
      "Invoice Date",
      "Total Amount",
      "Received Amount",
      "Balance Due",
      "Status",
    ];
    const rows = rawInvoices.map((inv: InvoiceType) => {
      const clientName =
        inv.company?.name || inv.customer?.company || inv.customer?.name || "";
      const projectName = inv.project?.name || "";
      return [
        inv.invoiceNumber || "",
        `"${clientName.replace(/"/g, '""')}"`,
        `"${projectName.replace(/"/g, '""')}"`,
        inv.invoiceDate ? new Date(inv.invoiceDate).toISOString().slice(0, 10) : "",
        inv.totalAmount || inv.amount || 0,
        inv.paidAmount || 0,
        inv.balanceAmount || 0,
        inv.status || "DRAFT",
      ];
    });
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((row: (string | number)[]) => row.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `crm_simpluxe_invoices_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rawInvoices]);

  return {
    data,
    rawInvoices,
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
    selectedInvoiceIds,
    setSelectedInvoiceIds,
    isAllCurrentPageSelected,
    toggleSelectAllCurrentPage,
    toggleSelectInvoice,
    filteredInvoices,
    paginatedInvoices,
    totalInvoices: filteredInvoices.length,
    exportCSV,
    getInvoiceColor,
  };
}
