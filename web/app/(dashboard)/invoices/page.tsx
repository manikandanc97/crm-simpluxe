"use client";

import { PageEmptyState } from "@/shared/components/EmptyState";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { useState } from "react";
import dynamic from "next/dynamic";
import {
  ReceiptIndianRupee,
  Plus,
  Download,
  Trash2,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import type { InvoiceType } from "@/shared/types/invoice";
import {
  CRMPageContainer,
  CRMPageHeader,
  CRMTableCard,
  CRMToolbar,
  CRMPagination,
  CRMDeleteDialog,
} from "@/shared/components/crm";
import { InvoicesSummaryFooter } from "@/features/invoices/components/InvoicesSummaryFooter";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import {
  useDeleteInvoice,
  useUpdateInvoice,
  useSendInvoiceEmail,
} from "@/shared/hooks/use-invoices";
import { useCurrency } from "@/shared/hooks/use-currency";
import { InvoicesDataTable } from "@/features/invoices/components/InvoicesDataTable";
import { useInvoicesUrlState } from "@/features/invoices/hooks/use-invoices-url-state";
import { useInvoicesData } from "@/features/invoices/hooks/use-invoices-data";

const CreateInvoiceModal = dynamic(
  () => import("@/features/invoices/components/CreateInvoiceModal").then((mod) => mod.CreateInvoiceModal),
  { ssr: false }
);

const InvoiceDetailModal = dynamic(
  () => import("@/features/invoices/components/InvoiceDetailModal").then((mod) => mod.InvoiceDetailModal),
  { ssr: false }
);

const RecordPaymentModal = dynamic(
  () => import("@/features/invoices/components/RecordPaymentModal").then((mod) => mod.RecordPaymentModal),
  { ssr: false }
);

export default function InvoicesPage() {
  const { hasPermission } = useAuth();
  const { formatCurrency } = useCurrency();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [invoiceToPay, setInvoiceToPay] = useState<InvoiceType | null>(null);

  const [invoiceToDelete, setInvoiceToDelete] = useState<InvoiceType | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [invoiceToCancel, setInvoiceToCancel] = useState<InvoiceType | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  useInvoicesUrlState({
    setIsCreateModalOpen,
  });

  const {
    data,
    refetch,
    isInitialLoading,
    isError,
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
    selectedInvoiceIds,
    setSelectedInvoiceIds,
    isAllCurrentPageSelected,
    toggleSelectAllCurrentPage,
    toggleSelectInvoice,
    filteredInvoices,
    paginatedInvoices,
    totalInvoices,
    exportCSV,
  } = useInvoicesData();

  const { mutateAsync: deleteInvoiceMutate } = useDeleteInvoice();
  const { mutateAsync: updateInvoiceMutate } = useUpdateInvoice();
  const { mutateAsync: sendInvoiceMutate } = useSendInvoiceEmail();

  const handleOpenDetail = (id: string) => {
    setSelectedInvoiceId(id);
    setIsDetailModalOpen(true);
  };

  const handlePrintPdf = (id: string) => {
    window.open(`/invoices/${id}/pdf?from=invoices`, "_blank");
  };

  const handleSendInvoice = async (inv: InvoiceType) => {
    try {
      await sendInvoiceMutate({
        id: inv.id,
        payload: { recipientEmail: inv.customer?.email || undefined },
      });
      refetch();
    } catch {
      // Handled by mutation toast
    }
  };

  const handleDeleteDraft = async () => {
    if (!invoiceToDelete) return;
    try {
      setDeleting(true);
      await deleteInvoiceMutate(invoiceToDelete.id);
      setSelectedInvoiceIds((prev) => prev.filter((id) => id !== invoiceToDelete.id));
      setInvoiceToDelete(null);
      refetch();
    } catch {
      // Handled by mutation toast
    } finally {
      setDeleting(false);
    }
  };

  const handleCancelInvoice = async () => {
    if (!invoiceToCancel) return;
    try {
      setCancelling(true);
      await updateInvoiceMutate({ id: invoiceToCancel.id, payload: { status: "CANCELLED" } });
      setInvoiceToCancel(null);
      refetch();
    } catch {
      // Handled by mutation toast
    } finally {
      setCancelling(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedInvoiceIds.length === 0) return;
    try {
      setBulkDeleting(true);
      for (const id of selectedInvoiceIds) {
        await deleteInvoiceMutate(id);
      }
      setSelectedInvoiceIds([]);
      setBulkDeleteModalOpen(false);
      refetch();
    } catch {
      // Error toast is handled by useDeleteInvoice
    } finally {
      setBulkDeleting(false);
    }
  };

  const selectedDraftCount = filteredInvoices.filter(
    (inv) =>
      selectedInvoiceIds.includes(inv.id) &&
      (inv.lifecycleStatus || inv.status || "DRAFT").toUpperCase() === "DRAFT"
  ).length;
  const allSelectedAreDrafts =
    selectedInvoiceIds.length > 0 && selectedDraftCount === selectedInvoiceIds.length;

  if (isError && !data) {
    return (
      <CRMPageContainer twoStageScroll>
        <PageErrorState
          title="Failed to load invoices"
          description="An error occurred while loading your invoices list. Please check your connection and try again."
          onRetry={() => { refetch(); }}
        />
      </CRMPageContainer>
    );
  }

  const isEmpty = Boolean(
    !isInitialLoading &&
      !hasActiveFilters &&
      Array.isArray(data?.invoices) &&
      data.invoices.length === 0 &&
      (data?.stats?.totalCount ?? 0) === 0
  );
  const stats = data?.stats;
  const createAction = hasPermission(PERMISSIONS.INVOICES_CREATE)
    ? { label: "Create Invoice", icon: Plus, onClick: () => setIsCreateModalOpen(true) }
    : undefined;
  const canRecordPayments = hasPermission(PERMISSIONS.INVOICES_PAYMENT);
  const canSendInvoices = hasPermission(PERMISSIONS.INVOICES_SEND);

  return (
    <CRMPageContainer twoStageScroll={!isEmpty} fillContent={isEmpty}>
      <CRMPageHeader
        title="Invoices"
        description="Official client billing documents linked to projects."
        icon={ReceiptIndianRupee}
        primaryAction={isEmpty ? undefined : createAction}
      />

      {isEmpty ? (
        <PageEmptyState
          icon={ReceiptIndianRupee}
          title="No invoices yet"
          description="Generate an invoice from a project to bill a customer."
          primaryAction={createAction}
        />
      ) : (
        <CRMTableCard>
          <CRMToolbar
            searchQuery={search}
            setSearchQuery={setSearch}
            placeholder="Search by invoice number, customer, project..."
            selectedCount={selectedInvoiceIds.length}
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
                onValueChange={(val) => setStatusFilter(val)}
              >
                <SelectTrigger
                  aria-label="Filter by status"
                  className="h-9 w-full sm:w-[150px] px-3 rounded-lg bg-background border-border/70 text-xs font-semibold text-foreground shadow-xs focus:ring-2 focus:ring-primary/20 cursor-pointer"
                >
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="text-xs font-medium cursor-pointer">
                    All Status
                  </SelectItem>
                  <SelectItem value="DRAFT" className="text-xs font-medium cursor-pointer">
                    Draft
                  </SelectItem>
                  <SelectItem value="SENT" className="text-xs font-medium cursor-pointer">
                    Sent
                  </SelectItem>
                  <SelectItem value="UNPAID" className="text-xs font-medium cursor-pointer">
                    Unpaid
                  </SelectItem>
                  <SelectItem value="PARTIALLY_PAID" className="text-xs font-medium cursor-pointer">
                    Partially Paid
                  </SelectItem>
                  <SelectItem value="PAID" className="text-xs font-medium cursor-pointer">
                    Paid
                  </SelectItem>
                  <SelectItem value="OVERDUE" className="text-xs font-medium cursor-pointer">
                    Overdue
                  </SelectItem>
                  <SelectItem value="CANCELLED" className="text-xs font-medium cursor-pointer">
                    Cancelled
                  </SelectItem>
                </SelectContent>
              </Select>
            }
            bulkActions={
              allSelectedAreDrafts ? (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setBulkDeleteModalOpen(true)}
                  className="h-8 text-xs font-semibold px-2.5 gap-1.5 cursor-pointer shadow-xs"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete Drafts ({selectedInvoiceIds.length})</span>
                </Button>
              ) : undefined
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
                    className="flex-1 sm:flex-none gap-1.5 text-xs font-semibold cursor-pointer animate-in fade-in zoom-in-95 duration-150"
                  >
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

          <InvoicesDataTable
            paginatedInvoices={paginatedInvoices}
            isInitialLoading={isInitialLoading}
            selectedInvoiceIds={selectedInvoiceIds}
            setSelectedInvoiceIds={setSelectedInvoiceIds}
            isAllCurrentPageSelected={isAllCurrentPageSelected}
            toggleSelectAllCurrentPage={toggleSelectAllCurrentPage}
            toggleSelectInvoice={toggleSelectInvoice}
            sortConfig={sortConfig}
            setSort={setSort}
            emptyPage={currentPage > 1 && filteredInvoices.length > 0}
            hasActiveFilters={hasActiveFilters}
            search={search}
            handleClearFilters={handleClearFilters}
            formatCurrency={formatCurrency}
            onOpenDetail={handleOpenDetail}
            onPrintPdf={handlePrintPdf}
            onSendInvoice={canSendInvoices ? handleSendInvoice : undefined}
            onRecordPayment={canRecordPayments ? (inv) => setInvoiceToPay(inv) : undefined}
            onDeleteDraft={(inv) => setInvoiceToDelete(inv)}
            onCancelInvoice={(inv) => setInvoiceToCancel(inv)}
          />

          <InvoicesSummaryFooter
            stats={stats}
            currency={data?.invoices?.[0]?.currency || "INR"}
            loading={isInitialLoading}
          />

          <CRMPagination
            loading={isInitialLoading}
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalInvoices}
            rowsPerPage={rowsPerPage}
            onPageChange={setCurrentPage}
            onRowsPerPageChange={(rows) => {
              setRowsPerPage(rows);
              setCurrentPage(1);
            }}
            itemName="Invoices"
            pageSizeOptions={[10, 20, 50, 100]}
          />
        </CRMTableCard>
      )}

      {isCreateModalOpen && Boolean(createAction) && (
        <CreateInvoiceModal
          isOpen
          onClose={() => {
            setIsCreateModalOpen(false);
            refetch();
          }}
        />
      )}

      {isDetailModalOpen && selectedInvoiceId && (
        <InvoiceDetailModal
          invoiceId={selectedInvoiceId}
          isOpen
          onRecordPayment={
            canRecordPayments
              ? (inv) => {
                  setInvoiceToPay(inv);
                }
              : undefined
          }
          onClose={() => {
            setIsDetailModalOpen(false);
            setSelectedInvoiceId(null);
            refetch();
          }}
        />
      )}

      {invoiceToPay && (
        <RecordPaymentModal
          invoice={invoiceToPay}
          isOpen
          onClose={() => setInvoiceToPay(null)}
          onSuccess={() => {
            refetch();
          }}
        />
      )}

      <CRMDeleteDialog
        mode="single"
        isOpen={Boolean(invoiceToDelete)}
        onOpenChange={(open) => !open && setInvoiceToDelete(null)}
        title="Delete Draft Invoice?"
        itemName="Draft Invoice"
        description={
          <>
            Are you sure you want to delete draft invoice{" "}
            <strong className="text-foreground">{invoiceToDelete?.invoiceNumber}</strong>? This action cannot
            be undone.
          </>
        }
        confirmLabel="Delete Draft"
        onConfirm={handleDeleteDraft}
        isDeleting={deleting}
      />

      <CRMDeleteDialog
        mode="single"
        isOpen={Boolean(invoiceToCancel)}
        onOpenChange={(open) => !open && setInvoiceToCancel(null)}
        title="Cancel Invoice?"
        itemName="Invoice"
        description={
          <>
            Cancel issued invoice{" "}
            <strong className="text-foreground">{invoiceToCancel?.invoiceNumber}</strong>? The record will be
            preserved for audit history and removed from collectible balances.
          </>
        }
        confirmLabel="Cancel Invoice"
        onConfirm={handleCancelInvoice}
        isDeleting={cancelling}
      />

      <CRMDeleteDialog
        mode="bulk"
        isOpen={bulkDeleteModalOpen}
        onOpenChange={setBulkDeleteModalOpen}
        title={`Delete ${selectedInvoiceIds.length} Selected Drafts?`}
        itemName="Draft Invoice"
        selectedCount={selectedInvoiceIds.length}
        description="This will permanently delete the selected draft invoices. Issued invoices cannot be permanently deleted."
        confirmLabel="Delete Drafts"
        onConfirm={handleBulkDelete}
        isDeleting={bulkDeleting}
      />
    </CRMPageContainer>
  );
}
