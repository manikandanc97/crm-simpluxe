"use client";

import { PageEmptyState } from "@/shared/components/EmptyState";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Palette,
  Plus,
  Download,
  Trash2,
  RotateCcw,
} from "lucide-react";
import dynamic from "next/dynamic";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  CRMPageContainer,
  CRMPageHeader,
  CRMTableCard,
  CRMToolbar,
  CRMPagination,
  CRMDeleteDialog,
} from "@/shared/components/crm";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import {
  useDeleteQuotation,
  useUpdateQuotationStatus,
  useCreateQuotation,
} from "@/shared/hooks/use-crm";
import { useCurrency } from "@/shared/hooks/use-currency";
import { QuotationType } from "@/shared/types/quotation";
import { buildQuotationDuplicatePayload } from "@/features/quotations/utils/quotation-duplicate";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useQuotationsData } from "@/features/quotations/hooks/use-quotations-data";
import { useQuotationsUrlState } from "@/features/quotations/hooks/use-quotations-url-state";
import { QuotationsDataTable } from "@/features/quotations/components/QuotationsDataTable";

const QuotationContextualSettings = dynamic(
  () =>
    import("@/features/quotations/components/QuotationContextualSettings").then(
      (mod) => mod.QuotationContextualSettings
    ),
  { ssr: false }
);

export default function QuotationsPage() {
  const router = useRouter();
  const { isHydrated, isAuthenticated, isInitializing, hasPermission } = useAuth();
  const { formatCurrency } = useCurrency();

  // ─── Data hook ────────────────────────────────────────────────────────────
  const {
    hasLoadedQuotations,
    safeQuotations,
    isLoading: loading,
    isPending,
    isError,
    refetch,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    selectedQuoteIds,
    setSelectedQuoteIds,
    sortConfig,
    setSort,
    currentPage,
    setCurrentPage,
    rowsPerPage,
    setRowsPerPage,
    filteredQuotations,
    paginatedQuotations,
    totalPages,
    hasActiveFilters,
    handleClearFilters,
    exportCSV,
  } = useQuotationsData();

  // ─── Mutations ────────────────────────────────────────────────────────────
  const { mutateAsync: deleteQuotationMutate } = useDeleteQuotation();
  const { mutate: updateStatusMutate } = useUpdateQuotationStatus();
  const { mutate: createQuotationMutate } = useCreateQuotation();

  // ─── Modal / panel state ──────────────────────────────────────────────────
  const [customizeOpen, setCustomizeOpen] = useState(false);

  // ─── Delete state ─────────────────────────────────────────────────────────
  const [quoteToDelete, setQuoteToDelete] = useState<QuotationType | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // ─── URL state sync ────────────────────────────────────────────────────────
  useQuotationsUrlState();

  // ─── Helpers ──────────────────────────────────────────────────────────────
  const handleDuplicate = (quote: QuotationType) => {
    const duplicateData = buildQuotationDuplicatePayload(quote);
    createQuotationMutate(duplicateData);
  };

  const handleDeleteSingle = async () => {
    if (!quoteToDelete) return;
    try {
      setDeleting(true);
      await deleteQuotationMutate(quoteToDelete.id);
      setSelectedQuoteIds((prev) => prev.filter((id) => id !== quoteToDelete.id));
      setQuoteToDelete(null);
      refetch();
    } catch {
      // Error handled by mutation toast
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedQuoteIds.length === 0) return;
    try {
      setBulkDeleting(true);
      for (const id of selectedQuoteIds) {
        await deleteQuotationMutate(id);
      }
      setSelectedQuoteIds([]);
      setBulkDeleteModalOpen(false);
      refetch();
    } catch {
      // Error toast is handled by useDeleteQuotation
    } finally {
      setBulkDeleting(false);
    }
  };

  const isInitialLoading =
    safeQuotations.length === 0 && (loading || isPending || !isHydrated || !isAuthenticated || isInitializing);

  if (isError && !hasLoadedQuotations) {
    return (
      <CRMPageContainer twoStageScroll>
        <PageErrorState
          title="Failed to load quotations"
          description="An error occurred while loading your quotations list. Please check your connection and try again."
          onRetry={() => { refetch(); }}
        />
      </CRMPageContainer>
    );
  }

  const isEmpty = Boolean(!isInitialLoading && hasLoadedQuotations && safeQuotations.length === 0);
  const createAction = hasPermission(PERMISSIONS.QUOTATIONS_CREATE)
    ? { label: "Create Quote", icon: Plus, onClick: () => router.push("/quotations/new") }
    : undefined;

  return (
    <CRMPageContainer twoStageScroll={!isEmpty} fillContent={isEmpty}>
      {/* 1. Canonical Page Header */}
      <CRMPageHeader
        title="Quotations"
        description="Manage quotations and track their status."
        icon={FileText}
        secondaryActions={[
          {
            label: "Customize",
            icon: Palette,
            variant: "outline",
            onClick: () => setCustomizeOpen(true),
          },
        ]}
        primaryAction={isEmpty ? undefined : createAction}
      />

      {/* 2. Main Card Container */}
      {isEmpty ? (
        <PageEmptyState
          icon={FileText}
          title="No quotations yet"
          description="Create a quotation to share pricing with a customer."
          primaryAction={createAction}
        />
      ) : (
      <CRMTableCard>
        {/* Canonical Toolbar */}
        <CRMToolbar
          searchQuery={search}
          setSearchQuery={setSearch}
          placeholder="Search quotations, projects, customers"
          selectedCount={selectedQuoteIds.length}
          mobileSearchAction={
            <Button
              variant="outline"
              size="icon"
              onClick={exportCSV}
              aria-label="Export"
              title="Export"
              className="h-9 w-9 shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 text-muted-foreground" />
            </Button>
          }
          filters={
            <Select
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as typeof statusFilter)}
            >
              <SelectTrigger
                aria-label="Status filter"
                className="w-full sm:w-[130px] border-border font-semibold shadow-none cursor-pointer"
              >
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL" className="text-xs font-medium cursor-pointer">All Status</SelectItem>
                <SelectItem value="DRAFT" className="text-xs font-medium cursor-pointer">Draft</SelectItem>
                <SelectItem value="SENT" className="text-xs font-medium cursor-pointer">Sent</SelectItem>
                <SelectItem value="ACCEPTED" className="text-xs font-medium cursor-pointer">Accepted</SelectItem>
                <SelectItem value="REJECTED" className="text-xs font-medium cursor-pointer">Rejected</SelectItem>
                <SelectItem value="EXPIRED" className="text-xs font-medium cursor-pointer">Expired</SelectItem>
              </SelectContent>
            </Select>
          }
          bulkActions={
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setBulkDeleteModalOpen(true)}
              className="h-8 text-xs font-semibold px-2.5 gap-1.5 cursor-pointer shadow-xs"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete ({selectedQuoteIds.length})</span>
            </Button>
          }
          actions={
            <div
              className={
                hasActiveFilters
                  ? "flex w-full items-center gap-2 sm:w-auto"
                  : "hidden sm:flex sm:w-auto sm:items-center sm:gap-2"
              }
            >
              {hasActiveFilters && (
                <Button
                  variant="outline"
                  onClick={handleClearFilters}
                  className="flex-1 sm:flex-none gap-1.5 text-xs font-semibold cursor-pointer animate-in fade-in zoom-in-95 duration-150" >
                  <RotateCcw className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span>Reset Filters</span>
                </Button>
              )}
              <Button
                variant="outline"
                size="icon"
                onClick={exportCSV}
                aria-label="Export"
                title="Export"
                className="hidden sm:inline-flex h-9 w-9 shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 text-muted-foreground" />
              </Button>
            </div>
          }
        />

        {/* Table Content — QuotationsDataTable (canonical CRM table system) */}
        <QuotationsDataTable
          paginatedQuotations={paginatedQuotations}
          isInitialLoading={isInitialLoading}
          selectedQuoteIds={selectedQuoteIds}
          setSelectedQuoteIds={setSelectedQuoteIds}
          sortConfig={sortConfig}
          setSort={setSort}
          emptyPage={currentPage > 1 && filteredQuotations.length > 0}
          hasActiveFilters={hasActiveFilters}
          search={search}
          handleClearFilters={handleClearFilters}
          formatCurrency={formatCurrency}
          onViewQuote={(q) => router.push("/quotations/" + q.id)}
          onEditQuote={(q) => router.push("/quotations/" + q.id + "/edit")}
          onDeleteQuote={(q) => setQuoteToDelete(q)}
          onDuplicateQuote={handleDuplicate}
          onUpdateStatus={(id, status) =>
            updateStatusMutate({ id, status: status as "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED" | "EXPIRED" })
          }
          onCreateQuote={() => router.push("/quotations/new")}
        />

        {/* Canonical Pagination */}
        <CRMPagination
          loading={isInitialLoading}
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredQuotations.length}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={setRowsPerPage}
          itemName="Quotes"
          pageSizeOptions={[10, 20, 50, 100]}
        />
      </CRMTableCard>
      )}


      <QuotationContextualSettings
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        defaultSection="templates"
      />

      {/* Single Delete Dialog */}
      <CRMDeleteDialog
        mode="single"
        isOpen={Boolean(quoteToDelete)}
        onOpenChange={(open) => !open && setQuoteToDelete(null)}
        title="Delete Quotation?"
        itemName="Quotation"
        description={
          <>
            Are you sure you want to delete quotation{" "}
            <strong className="text-foreground">{quoteToDelete?.quoteId}</strong>? This action cannot be
            undone.
          </>
        }
        confirmLabel="Delete Quotation"
        onConfirm={handleDeleteSingle}
        isDeleting={deleting}
      />

      {/* Bulk Delete Dialog */}
      <CRMDeleteDialog
        mode="bulk"
        isOpen={bulkDeleteModalOpen}
        onOpenChange={setBulkDeleteModalOpen}
        title={`Delete ${selectedQuoteIds.length} Selected Quotations?`}
        itemName="Quotation"
        selectedCount={selectedQuoteIds.length}
        description="This will permanently delete all selected quotations. This action cannot be undone."
        confirmLabel="Delete Selected"
        onConfirm={handleBulkDelete}
        isDeleting={bulkDeleting}
      />

    </CRMPageContainer>
  );
}
