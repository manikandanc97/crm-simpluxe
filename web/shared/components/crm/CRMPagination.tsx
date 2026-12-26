"use client";

import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { cn } from "@/shared/lib/utils";
import { AppIcon } from "@/shared/components/icons/app-icon";

export interface CRMPaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  rowsPerPage: number;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rows: number) => void;
  itemName?: string;
  pageSizeOptions?: number[];
  className?: string;
  alwaysShow?: boolean;
}

export function CRMPagination({
  currentPage,
  totalPages,
  totalItems,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  itemName = "items",
  pageSizeOptions = [10, 20, 50, 100],
  className,
  alwaysShow = true,
}: CRMPaginationProps) {
  if (!alwaysShow && totalItems <= rowsPerPage) return null;

  const safeTotalItems = Math.max(0, totalItems);
  const safeTotalPages = Math.max(1, totalPages);
  const safeCurrentPage =
    safeTotalItems === 0 ? 1 : Math.min(Math.max(1, currentPage), safeTotalPages);
  const startItem = safeTotalItems === 0 ? 0 : (safeCurrentPage - 1) * rowsPerPage + 1;
  const endItem =
    safeTotalItems === 0 ? 0 : Math.min(safeCurrentPage * rowsPerPage, safeTotalItems);

  return (
    <nav
      role="navigation"
      aria-label="Pagination"
      className={cn(
        "px-3.5 py-2.5 sm:px-4 min-h-12 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-4 border-t border-border text-xs font-medium text-muted-foreground bg-card shrink-0",
        className
      )}
    >
      {/* Top row on mobile: range + rows selector (left group on desktop) */}
      <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
        <div className="whitespace-nowrap">
          Showing{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {startItem}
          </span>
          -
          <span className="font-semibold text-foreground tabular-nums">
            {endItem}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {safeTotalItems}
          </span>
          <span className="hidden sm:inline"> {itemName}</span>
        </div>

        {/* Mobile rows per page selector */}
        <div className="flex items-center gap-1.5 sm:hidden">
          <span className="whitespace-nowrap">Rows:</span>
          <Select
            value={String(rowsPerPage)}
            onValueChange={(val) => {
              onRowsPerPageChange(Number(val));
              onPageChange(1);
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Rows per page"
              className="h-8 w-[64px] px-2 border-border/60 bg-background text-xs font-semibold text-foreground cursor-pointer"
            >
              <SelectValue placeholder={String(rowsPerPage)} />
            </SelectTrigger>
            <SelectContent side="top" align="end">
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={String(size)} className="text-xs font-medium cursor-pointer">
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Bottom row on mobile / Right group on desktop */}
      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end sm:gap-4">
        {/* Desktop rows per page selector */}
        <div className="hidden sm:flex items-center gap-2">
          <span className="whitespace-nowrap">Rows per page:</span>
          <Select
            value={String(rowsPerPage)}
            onValueChange={(val) => {
              onRowsPerPageChange(Number(val));
              onPageChange(1);
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Rows per page"
              className="h-8 w-[72px] px-2.5 border-border/60 bg-background text-xs font-semibold text-foreground cursor-pointer"
            >
              <SelectValue placeholder={String(rowsPerPage)} />
            </SelectTrigger>
            <SelectContent side="top" align="end">
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={String(size)} className="text-xs font-medium cursor-pointer">
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Page indicator & navigation buttons */}
        <div className="flex w-full items-center justify-between gap-2.5 sm:w-auto sm:justify-end sm:gap-3">
          <span className="whitespace-nowrap">
            Page <strong className="text-foreground tabular-nums">{safeCurrentPage}</strong> of{" "}
            <strong className="text-foreground tabular-nums">{safeTotalPages}</strong>
          </span>

          <div className="flex items-center gap-1">
            {/* First Page */}
            <Button
              variant="outline"
              size="icon"
              disabled={safeCurrentPage <= 1 || safeTotalItems === 0}
              onClick={() => onPageChange(1)}
              className="group h-8 w-8 border-border/60 cursor-pointer disabled:opacity-40"
              title="First page"
              aria-label="First page"
            >
              <AppIcon name="chevronsLeft" icon={ChevronsLeft} size={14} className="h-4 w-4" />
            </Button>

            {/* Previous Page */}
            <Button
              variant="outline"
              size="icon"
              disabled={safeCurrentPage <= 1 || safeTotalItems === 0}
              onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
              className="group h-8 w-8 border-border/60 cursor-pointer disabled:opacity-40"
              title="Previous page"
              aria-label="Previous page"
            >
              <AppIcon name="chevronLeft" icon={ChevronLeft} size={14} className="h-4 w-4" />
            </Button>

            {/* Next Page */}
            <Button
              variant="outline"
              size="icon"
              disabled={safeCurrentPage >= safeTotalPages || safeTotalItems === 0}
              onClick={() => onPageChange(Math.min(safeTotalPages, safeCurrentPage + 1))}
              className="group h-8 w-8 border-border/60 cursor-pointer disabled:opacity-40"
              title="Next page"
              aria-label="Next page"
            >
              <AppIcon name="chevronRight" icon={ChevronRight} size={14} className="h-4 w-4" />
            </Button>

            {/* Last Page */}
            <Button
              variant="outline"
              size="icon"
              disabled={safeCurrentPage >= safeTotalPages || safeTotalItems === 0}
              onClick={() => onPageChange(safeTotalPages)}
              className="group h-8 w-8 border-border/60 cursor-pointer disabled:opacity-40"
              title="Last page"
              aria-label="Last page"
            >
              <AppIcon name="chevronsRight" icon={ChevronsRight} size={14} className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </nav>
  );
}
