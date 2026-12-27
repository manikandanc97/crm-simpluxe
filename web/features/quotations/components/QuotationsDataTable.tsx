"use client";

import { useMemo } from "react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import {
  FileText,
  Calendar,
  Eye,
  Pencil,
  Download,
  Copy,
  Trash2,
} from "lucide-react";
import { CRMDataTable, CRMDataTableColumn } from "@/shared/components/crm/CRMDataTable";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { CRMActionMenu } from "@/shared/components/crm/CRMActionMenu";
import { Checkbox } from "@/shared/ui/checkbox";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import { cn } from "@/shared/lib/utils";
import { getOrgAvatarColor } from "@/shared/utils/avatar-colors";
import { QuotationType } from "@/shared/types/quotation";
import { QuotationSortConfig } from "@/features/quotations/hooks/use-quotations-data";
import {
  getQuotationStatusLabel,
  getQuotationStatusVariant,
} from "@/features/quotations/utils/quotation-status";
import type { SortDirection } from "@/shared/components/DataTableColumnHeader";

// ─── Props ─────────────────────────────────────────────────────────────────
export interface QuotationsDataTableProps {
  paginatedQuotations: QuotationType[];
  isInitialLoading: boolean;
  selectedQuoteIds: string[];
  setSelectedQuoteIds: React.Dispatch<React.SetStateAction<string[]>>;
  sortConfig: QuotationSortConfig | null;
  setSort: (key: string, dir: "asc" | "desc" | null) => void;
  hasActiveFilters: boolean;
  emptyPage: boolean;
  search: string;
  handleClearFilters: () => void;
  formatCurrency: (v: number) => string;
  onViewQuote: (quote: QuotationType) => void;
  onEditQuote: (quote: QuotationType) => void;
  onDeleteQuote: (quote: QuotationType) => void;
  onDuplicateQuote: (quote: QuotationType) => void;
  onUpdateStatus: (id: string, status: string) => void;
  onCreateQuote: () => void;
}

// ─── Component ─────────────────────────────────────────────────────────────
export function QuotationsDataTable({
  paginatedQuotations,
  isInitialLoading,
  selectedQuoteIds,
  setSelectedQuoteIds,
  sortConfig,
  setSort,
  hasActiveFilters,
  emptyPage,
  search,
  handleClearFilters,
  formatCurrency: _formatCurrency,
  onViewQuote,
  onEditQuote,
  onDeleteQuote,
  onDuplicateQuote,
}: QuotationsDataTableProps) {
  const { hasPermission } = useAuth();
  const canDelete = hasPermission(PERMISSIONS.QUOTATIONS_DELETE);
  const canEdit = hasPermission(PERMISSIONS.QUOTATIONS_UPDATE) || hasPermission(PERMISSIONS.QUOTATIONS_UPDATE_ASSIGNED);
  const canDuplicate = hasPermission(PERMISSIONS.QUOTATIONS_CREATE);
  // Master-checkbox: current page selection state
  const allPageSelected =
    paginatedQuotations.length > 0 &&
    paginatedQuotations.every((q) => selectedQuoteIds.includes(q.id));

  const somePageSelected =
    !allPageSelected &&
    paginatedQuotations.some((q) => selectedQuoteIds.includes(q.id));

  // Stable sort direction per key for DataTableColumnHeader
  const sortDirection = useMemo(
    () => (key: string) =>
      sortConfig?.key === key ? (sortConfig.direction as SortDirection) : null,
    [sortConfig]
  );

  const columns = useMemo<CRMDataTableColumn<QuotationType>[]>(() => {
    return [
      // 1. Master Checkbox
      {
        loadingVariant: "checkbox",
        header: (
          <div className="flex items-center justify-center">
            <Checkbox
              checked={allPageSelected ? true : somePageSelected ? "indeterminate" : false}
              onCheckedChange={(checked) => {
                if (checked) {
                  setSelectedQuoteIds((prev) =>
                    Array.from(new Set([...prev, ...paginatedQuotations.map((q) => q.id)]))
                  );
                } else {
                  const pageIds = new Set(paginatedQuotations.map((q) => q.id));
                  setSelectedQuoteIds((prev) => prev.filter((id) => !pageIds.has(id)));
                }
              }}
              aria-label="Select all on this page"
              className="mx-auto"
            />
          </div>
        ),
        cell: (quote) => {
          const isSelected = selectedQuoteIds.includes(quote.id);
          return (
            <div
              className="flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <Checkbox
                checked={isSelected}
                onCheckedChange={() => {
                  setSelectedQuoteIds((prev) =>
                    prev.includes(quote.id)
                      ? prev.filter((id) => id !== quote.id)
                      : [...prev, quote.id]
                  );
                }}
                aria-label={`Select quotation ${quote.quoteId}`}
                className="mx-auto"
              />
            </div>
          );
        },
        className: "w-12 px-4 py-3.5 text-center",
        headerClassName: "w-12 px-4 py-3.5 text-center",
        align: "center",
      },

      // 2. Quote # & Icon
      {
        loadingVariant: "avatar",
        header: "Quote #",
        sortable: true,
        sortDirection: sortDirection("quoteId"),
        onSort: (dir) => setSort("quoteId", dir),
        cell: (quote) => {
          const color = getOrgAvatarColor(quote.client || quote.quoteId);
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
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onViewQuote(quote);
                  }}
                  className="font-bold text-sm text-foreground hover:text-primary transition-colors cursor-pointer truncate font-mono block text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xs"
                >
                  {quote.quoteId}
                </button>
              </div>
            </div>
          );
        },
        className: "px-4 py-3.5 font-medium overflow-hidden",
      },

      // 3. Customer
      {
        header: "Customer",
        sortable: true,
        sortDirection: sortDirection("client"),
        onSort: (dir) => setSort("client", dir),
        cell: (quote) => {
          const color = getOrgAvatarColor(quote.client || "C");
          return (
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={cn(
                  "h-6 w-6 rounded-full border flex items-center justify-center crm-type-overline font-bold shrink-0 uppercase",
                  color.bg,
                  color.text,
                  color.border
                )}
              >
                {quote.client ? quote.client.charAt(0) : "C"}
              </div>
              <span className="text-xs font-semibold text-foreground truncate">
                {quote.client || "Untitled Client"}
              </span>
            </div>
          );
        },
        className: "px-4 py-3.5",
      },


      // 4. Quote Value
      {
        header: "Total amount",
        sortable: true,
        sortDirection: sortDirection("amount"),
        onSort: (dir) => setSort("amount", dir),
        cell: (quote) => (
          <span className="font-bold text-foreground text-xs font-mono">
            <CurrencyValue value={quote.amountValue ?? 0} currency={quote.currency || "INR"} className="font-bold text-foreground text-xs font-mono" />
          </span>
        ),
        className: "px-4 py-3.5",
      },

      // 5. Valid Until
      {
        header: "Quotation date",
        sortable: true,
        sortDirection: sortDirection("quotationDate"),
        onSort: (dir) => setSort("quotationDate", dir),
        cell: (quote) => (
          <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
            <span>{quote.quotationDate || "—"}</span>
          </div>
        ),
        className: "px-4 py-3.5",
      },

      // 6. Status
      {
        header: "Status",
        sortable: true,
        sortDirection: sortDirection("status"),
        onSort: (dir) => setSort("status", dir),
        cell: (quote) => (
          <StatusBadge
            status={getQuotationStatusLabel(quote.status)}
            variant={getQuotationStatusVariant(quote.status)}
          />
        ),
        className: "px-4 py-3.5",
      },

      // 7. Actions
      {
        header: <span className="sr-only">Actions</span>,
        align: "right",
        cell: (quote) => (
          <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-end">
            <CRMActionMenu
              triggerOrientation="vertical"
              items={[
                {
                  label: "View Details",
                  icon: Eye,
                  onClick: () => onViewQuote(quote),
                },
                {
                  label: "Edit Quote",
                  hidden: !canEdit,
                  icon: Pencil,
                  onClick: () => onEditQuote(quote),
                },
                {
                  label: "Preview quotation",
                  icon: Download,
                  onClick: () => window.open(`/quotations/${quote.id}/pdf`, "_blank", "noopener,noreferrer"),
                },
                {
                  label: "Duplicate Quote",
                  hidden: !canDuplicate,
                  icon: Copy,
                  onClick: () => onDuplicateQuote(quote),
                },
                {
                  label: "Delete Quote",
                  hidden: !canDelete,
                  icon: Trash2,
                  variant: "destructive" as const,
                  separatorBefore: true,
                  onClick: (e: React.MouseEvent) => {
                    e.stopPropagation();
                    onDeleteQuote(quote);
                  },
                },
              ]}
            />
          </div>
        ),
        className: "w-16 px-4 py-3.5 text-right",
        headerClassName: "w-16 px-4 py-3.5 text-right",
      },
    ];
  }, [
    canDelete,
    canDuplicate,
    canEdit,
    allPageSelected,
    somePageSelected,
    paginatedQuotations,
    selectedQuoteIds,
    setSelectedQuoteIds,
    sortDirection,
    setSort,

    onViewQuote,
    onEditQuote,
    onDuplicateQuote,
    onDeleteQuote,
  ]);

  return (
    <CRMDataTable
      data={paginatedQuotations}
      columns={columns}
      isLoading={isInitialLoading}
      onRowClick={(quote) => onViewQuote(quote)}
      hasPagination={false}
      rowClassName={(quote) =>
        cn(
          "group h-16 hover:bg-muted/30 transition-colors",
          selectedQuoteIds.includes(quote.id) && "bg-primary/[0.03]"
        )
      }
      emptyPage={emptyPage}
      emptyIcon={FileText}
      emptyTitle="No quotations yet"
      emptyCriteria={search.trim() ? "search" : hasActiveFilters ? "filter" : undefined}
      onResetEmptyCriteria={handleClearFilters}
      emptyDescription="Sales quotations appear here."
    />
  );
}
