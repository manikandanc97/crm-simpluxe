"use client";

import { useMemo } from "react";
import { ReceiptIndianRupee, Eye, Printer, Trash2, Ban, Send, Banknote } from "lucide-react";
import { CRMDataTable, CRMDataTableColumn } from "@/shared/components/crm/CRMDataTable";
import { StatusBadge, StatusVariant } from "@/shared/components/StatusBadge";
import { CRMActionMenu } from "@/shared/components/crm/CRMActionMenu";
import { Checkbox } from "@/shared/ui/checkbox";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import { cn } from "@/shared/lib/utils";
import { formatDate } from "@/shared/utils/formatters";
import { getOrgAvatarColor } from "@/shared/utils/avatar-colors";
import { InvoiceSortConfig } from "@/features/invoices/hooks/use-invoices-data";
import type { SortDirection } from "@/shared/components/DataTableColumnHeader";
import type { InvoiceType } from "@/shared/types/invoice";

export function getInvoiceStatusLabel(status?: string): string {
  const norm = status?.trim().toUpperCase();
  const labels: Record<string, string> = {
    DRAFT: "Draft",
    SENT: "Sent",
    VIEWED: "Viewed",
    UNPAID: "Unpaid",
    PARTIALLY_PAID: "Partially Paid",
    PAID: "Paid",
    OVERDUE: "Overdue",
    CANCELLED: "Cancelled",
    VOID: "Void",
    REFUNDED: "Refunded",
  };
  if (!norm) return "Draft";
  return (
    labels[norm] ??
    norm
      .split("_")
      .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
      .join(" ")
  );
}

export function getInvoiceStatusVariant(
  status?: string,
  paymentStatus?: string,
  isOverdue?: boolean
): StatusVariant {
  const normStatus = status?.toUpperCase();
  const normPayment = paymentStatus?.toUpperCase();

  if (normStatus === "CANCELLED" || normStatus === "VOID" || normStatus === "REFUNDED") {
    return "neutral";
  }
  if (normStatus === "DRAFT") return "neutral";
  if (normStatus === "PAID" || normPayment === "PAID") return "success";
  if (normPayment === "PARTIALLY_PAID" || normStatus === "PARTIALLY_PAID") return "warning";
  if (normStatus === "OVERDUE" || normPayment === "OVERDUE" || isOverdue) return "destructive";
  if (normStatus === "SENT" || normStatus === "VIEWED") return "info";
  return "neutral";
}

export interface InvoicesDataTableProps {
  paginatedInvoices: InvoiceType[];
  isInitialLoading: boolean;
  selectedInvoiceIds: string[];
  setSelectedInvoiceIds: React.Dispatch<React.SetStateAction<string[]>>;
  isAllCurrentPageSelected?: boolean;
  toggleSelectAllCurrentPage?: () => void;
  toggleSelectInvoice?: (id: string) => void;
  sortConfig: InvoiceSortConfig | null;
  setSort: (key: string, dir: "asc" | "desc" | null) => void;
  hasActiveFilters: boolean;
  emptyPage: boolean;
  search: string;
  handleClearFilters: () => void;
  formatCurrency: (amount: number, currency?: string) => string;
  onOpenDetail: (id: string) => void;
  onPrintPdf: (id: string) => void;
  onSendInvoice?: (invoice: InvoiceType) => void;
  onRecordPayment?: (invoice: InvoiceType) => void;
  onDeleteDraft: (invoice: InvoiceType) => void;
  onCancelInvoice: (invoice: InvoiceType) => void;
}

export function InvoicesDataTable({
  paginatedInvoices,
  isInitialLoading,
  selectedInvoiceIds,
  setSelectedInvoiceIds,
  isAllCurrentPageSelected,
  toggleSelectAllCurrentPage,
  toggleSelectInvoice,
  sortConfig,
  setSort,
  hasActiveFilters,
  emptyPage,
  search,
  handleClearFilters,
  onOpenDetail,
  onPrintPdf,
  onSendInvoice,
  onRecordPayment,
  onDeleteDraft,
  onCancelInvoice,
}: InvoicesDataTableProps) {
  const isAllSelected =
    isAllCurrentPageSelected !== undefined
      ? isAllCurrentPageSelected
      : paginatedInvoices.length > 0 &&
        paginatedInvoices.every((inv) => selectedInvoiceIds.includes(inv.id));

  const somePageSelected =
    !isAllSelected &&
    paginatedInvoices.some((inv) => selectedInvoiceIds.includes(inv.id));

  const sortDirection = useMemo(
    () => (key: string) =>
      sortConfig?.key === key ? (sortConfig.direction as SortDirection) : null,
    [sortConfig]
  );

  const columns = useMemo<CRMDataTableColumn<InvoiceType>[]>(() => {
    return [
      {
        loadingVariant: "checkbox",
        header: (
          <div className="flex items-center justify-center">
            <Checkbox
              checked={isAllSelected ? true : somePageSelected ? "indeterminate" : false}
              onCheckedChange={() => {
                if (toggleSelectAllCurrentPage) {
                  toggleSelectAllCurrentPage();
                } else if (isAllSelected) {
                  const pageIds = new Set(paginatedInvoices.map((inv) => inv.id));
                  setSelectedInvoiceIds((prev) => prev.filter((id) => !pageIds.has(id)));
                } else {
                  setSelectedInvoiceIds((prev) =>
                    Array.from(new Set([...prev, ...paginatedInvoices.map((inv) => inv.id)]))
                  );
                }
              }}
              aria-label="Select all on this page"
              className="mx-auto"
            />
          </div>
        ),
        cell: (inv: InvoiceType) => {
          const isSelected = selectedInvoiceIds.includes(inv.id);
          return (
            <div
              className="flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <Checkbox
                checked={isSelected}
                onCheckedChange={() => {
                  if (toggleSelectInvoice) {
                    toggleSelectInvoice(inv.id);
                  } else {
                    setSelectedInvoiceIds((prev) =>
                      prev.includes(inv.id)
                        ? prev.filter((id) => id !== inv.id)
                        : [...prev, inv.id]
                    );
                  }
                }}
                aria-label={`Select invoice ${inv.invoiceNumber || inv.id}`}
                className="mx-auto"
              />
            </div>
          );
        },
        className: "w-11 px-3 py-3 text-center",
        headerClassName: "w-11 px-3 py-3 text-center",
        align: "center",
      },
      {
        loadingVariant: "avatar",
        header: "Invoice Number",
        sortable: true,
        sortDirection: sortDirection("invoiceNumber"),
        onSort: (dir) => setSort("invoiceNumber", dir),
        cell: (inv: InvoiceType) => {
          const clientName =
            inv.company?.name || inv.customer?.company || inv.customer?.name || "";
          const color = getOrgAvatarColor(inv.project?.name || clientName || inv.invoiceNumber);
          return (
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={cn(
                  "h-10 w-10 rounded-lg flex items-center justify-center font-bold text-sm shadow-xs border shrink-0",
                  color.bg,
                  color.text,
                  color.border
                )}
              >
                <ReceiptIndianRupee className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDetail(inv.id);
                  }}
                  className="block w-full truncate rounded-xs text-left font-mono text-sm font-bold text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 cursor-pointer"
                >
                  {inv.invoiceNumber}
                </button>
              </div>
            </div>
          );
        },
        className: "px-4 py-3.5 font-medium overflow-hidden",
      },
      {
        header: "Project / Customer",
        sortable: true,
        sortDirection: sortDirection("project"),
        onSort: (dir) => setSort("project", dir),
        cell: (inv: InvoiceType) => {
          const companyName = inv.company?.name || inv.customer?.company || "";
          const contactName = inv.customer?.name || "";
          const clientName = companyName || contactName || "—";
          const projectName = inv.project?.name || "";
          const primaryText = projectName || clientName;
          const secondaryText = projectName
            ? clientName !== "—"
              ? clientName
              : ""
            : companyName && contactName && contactName !== companyName
              ? contactName
              : "";
          return (
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-foreground">{primaryText}</p>
              {secondaryText && (
                <p className="truncate crm-type-caption text-muted-foreground">{secondaryText}</p>
              )}
            </div>
          );
        },
        className: "px-4 py-3.5",
      },
      {
        header: "Invoice Date",
        sortable: true,
        sortDirection: sortDirection("invoiceDate"),
        onSort: (dir) => setSort("invoiceDate", dir),
        cell: (inv: InvoiceType) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {formatDate(inv.invoiceDate, "—")}
          </span>
        ),
        className: "px-4 py-3",
      },
      {
        header: "Total Amount",
        sortable: true,
        sortDirection: sortDirection("totalAmount"),
        onSort: (dir) => setSort("totalAmount", dir),
        align: "right",
        cell: (inv: InvoiceType) => (
          <CurrencyValue
            value={inv.totalAmount || inv.amount || 0}
            currency={inv.currency}
            className="font-mono text-xs font-semibold text-foreground"
          />
        ),
        className: "px-4 py-3 text-right",
      },
      {
        header: "Received",
        sortable: true,
        sortDirection: sortDirection("paidAmount"),
        onSort: (dir) => setSort("paidAmount", dir),
        align: "right",
        cell: (inv: InvoiceType) =>
          inv.paidAmount > 0 ? (
            <CurrencyValue
              value={inv.paidAmount}
              currency={inv.currency}
              className="font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400"
            />
          ) : (
            <span className="font-mono text-xs font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
              —
            </span>
          ),
        className: "px-4 py-3 text-right",
      },
      {
        header: "Balance Due",
        sortable: true,
        sortDirection: sortDirection("balanceAmount"),
        onSort: (dir) => setSort("balanceAmount", dir),
        align: "right",
        cell: (inv: InvoiceType) => (
          <CurrencyValue
            value={inv.balanceAmount || 0}
            currency={inv.currency}
            className="font-mono text-xs font-semibold text-foreground"
          />
        ),
        className: "px-4 py-3 text-right",
      },
      {
        header: "Status",
        sortable: true,
        sortDirection: sortDirection("status"),
        onSort: (dir) => setSort("status", dir),
        cell: (inv: InvoiceType) => (
          <StatusBadge
            status={getInvoiceStatusLabel(inv.status)}
            variant={getInvoiceStatusVariant(inv.status, inv.paymentStatus ?? undefined)}
          />
        ),
        className: "px-4 py-3",
      },
      {
        header: <span className="sr-only">Actions</span>,
        align: "right",
        cell: (inv: InvoiceType) => {
          const lifecycle = (inv.lifecycleStatus || inv.status || "DRAFT").toUpperCase();
          const isDraft = lifecycle === "DRAFT";
          const isTerminal =
            lifecycle === "CANCELLED" ||
            lifecycle === "VOID" ||
            lifecycle === "REFUNDED" ||
            lifecycle === "PAID";
          const canRecordPayment =
            !isDraft && !isTerminal && Number(inv.balanceAmount ?? 0) > 0;
          const hasPayments =
            Number(inv.paidAmount ?? 0) > 0 ||
            Number(inv.paymentsCount ?? 0) > 0 ||
            Number(inv.allocationsCount ?? 0) > 0;

          return (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-end">
              <CRMActionMenu
                triggerOrientation="vertical"
                items={[
                  {
                    label: "View Invoice",
                    icon: Eye,
                    onClick: () => onOpenDetail(inv.id),
                  },
                  {
                    label: "Print / PDF",
                    icon: Printer,
                    onClick: () => onPrintPdf(inv.id),
                  },
                  ...(isDraft && onSendInvoice
                    ? [
                        {
                          label: "Send Invoice",
                          icon: Send,
                          onClick: () => onSendInvoice(inv),
                        },
                      ]
                    : []),
                  ...(canRecordPayment && onRecordPayment
                    ? [
                        {
                          label: "Record Payment",
                          icon: Banknote,
                          onClick: () => onRecordPayment(inv),
                        },
                      ]
                    : []),
                  ...(isDraft && !hasPayments
                    ? [
                        {
                          label: "Delete Draft",
                          icon: Trash2,
                          variant: "destructive" as const,
                          separatorBefore: true,
                          onClick: () => onDeleteDraft(inv),
                        },
                      ]
                    : !isDraft && !isTerminal
                      ? [
                          {
                            label: "Cancel Invoice",
                            icon: Ban,
                            variant: "destructive" as const,
                            separatorBefore: true,
                            onClick: () => onCancelInvoice(inv),
                          },
                        ]
                      : []),
                ]}
              />
            </div>
          );
        },
        className: "w-14 px-3 py-3 text-right",
        headerClassName: "w-14 px-3 py-3 text-right",
      },
    ];
  }, [
    isAllSelected,
    somePageSelected,
    paginatedInvoices,
    selectedInvoiceIds,
    setSelectedInvoiceIds,
    toggleSelectAllCurrentPage,
    toggleSelectInvoice,
    sortDirection,
    setSort,
    onOpenDetail,
    onPrintPdf,
    onSendInvoice,
    onRecordPayment,
    onDeleteDraft,
    onCancelInvoice,
  ]);

  return (
    <CRMDataTable
      data={paginatedInvoices}
      columns={columns}
      isLoading={isInitialLoading}
      onRowClick={(inv) => onOpenDetail(inv.id)}
      hasPagination={false}
      rowClassName={(inv) =>
        cn(
          "group h-14 hover:bg-muted/30 transition-colors",
          selectedInvoiceIds.includes(inv.id) && "bg-primary/[0.03]"
        )
      }
      emptyPage={emptyPage}
      emptyIcon={ReceiptIndianRupee}
      emptyTitle="No invoices yet"
      emptyCriteria={search.trim() ? "search" : hasActiveFilters ? "filter" : undefined}
      onResetEmptyCriteria={handleClearFilters}
      emptyDescription="Issued and draft invoices will appear here."
    />
  );
}
