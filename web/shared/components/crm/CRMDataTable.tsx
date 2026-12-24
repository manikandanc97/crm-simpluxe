"use client";

import * as React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { cn } from "@/shared/lib/utils";
import { EmptyState, type EmptyStateAction } from "@/shared/components/EmptyState";
import { DataTableColumnHeader, SortDirection } from "@/shared/components/DataTableColumnHeader";
import { Skeleton } from "@/shared/ui/skeleton";
import { FilterX, AlertCircle, RefreshCw, type LucideIcon } from "lucide-react";
import { Button } from "@/shared/ui/button";

import { TableDensity } from "./table/DataTableDensityToggle";
export type { TableDensity };

export interface CRMDataTableColumn<T> {
  header: string | React.ReactNode;
  cell: (item: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
  /** Semantic alignment for this column */
  align?: "left" | "center" | "right";
  /** Whether this column supports sorting */
  sortable?: boolean;
  /** Current sort direction */
  sortDirection?: SortDirection;
  /** Called when user clicks sort on this column */
  onSort?: (direction: SortDirection) => void;
}

export type DataTableColumn<T> = CRMDataTableColumn<T>;

export interface CRMDataTableProps<T = unknown> {
  /** Declarative data source */
  data?: T[];
  /** Declarative columns definition */
  columns?: CRMDataTableColumn<T>[];
  /** Compound children fallback */
  children?: React.ReactNode;
  onRowClick?: (item: T) => void;
  className?: string;
  containerClassName?: string;
  wrapperClassName?: string;
  rowClassName?: string | ((item: T) => string);
  /** Row density scale */
  density?: TableDensity;
  emptyMessage?: string | React.ReactNode;
  emptyTitle?: string;
  emptyPage?: boolean;
  emptyDescription?: string;
  emptyIcon?: LucideIcon;
  emptyAction?: EmptyStateAction;
  emptyCriteria?: "search" | "filter";
  onResetEmptyCriteria?: () => void;
  hasPagination?: boolean;
  isLoading?: boolean;
  loadingRows?: number;
  isError?: boolean;
  error?: Error | string | null;
  onRetry?: () => void;
  getRowId?: (item: T, index: number) => string | number;
}

export const crmTableStyles = {
  container: "bg-transparent border-0 rounded-none shadow-none overflow-hidden flex flex-col flex-1 min-h-0",
  table: "w-full border-collapse text-left text-xs",
  header: "sticky top-0 z-20 bg-muted border-b border-border",
  body: "divide-y divide-border/40 text-xs",
  row: "group h-14 border-b border-border/40 align-middle hover:bg-muted/30 transition-colors",
  rowInteractive: "cursor-pointer transition-colors duration-150 hover:bg-muted/30",
  cell: "h-14 px-4 py-2.5 align-middle text-xs",
  headerCell: "h-10 px-4 py-2 text-left text-xs font-semibold text-foreground bg-muted whitespace-nowrap select-none",
} as const;

export function CRMDataTable<T = unknown>({
  data,
  columns,
  children,
  onRowClick,
  className,
  containerClassName,
  wrapperClassName,
  rowClassName,
  density = "default",
  emptyMessage,
  emptyTitle,
  emptyPage = false,
  emptyDescription,
  emptyIcon,
  emptyAction,
  emptyCriteria,
  onResetEmptyCriteria,
  hasPagination = true,
  isLoading = false,
  loadingRows = 5,
  isError = false,
  error,
  onRetry,
  getRowId,
}: CRMDataTableProps<T>) {
  // If declarative columns and data are provided, render declarative table
  if (columns && Array.isArray(data)) {
    const renderEmptyState = () => {
      if (React.isValidElement(emptyMessage)) {
        return emptyMessage;
      }
      if (emptyPage) {
        return <EmptyState size="sm" title="No records on this page" description="Go to a previous page to see available records." />;
      }
      const title = typeof emptyMessage === "string" ? emptyMessage : emptyTitle;
      return (
        <EmptyState
          size="sm"
          variant={emptyCriteria}
          icon={emptyCriteria ? undefined : emptyIcon}
          title={emptyCriteria ? undefined : title}
          description={emptyCriteria ? undefined : emptyDescription}
          primaryAction={emptyCriteria && onResetEmptyCriteria
            ? { label: emptyCriteria === "search" ? "Clear search and filters" : "Clear filters", icon: FilterX, onClick: onResetEmptyCriteria, variant: "outline" }
            : emptyAction}
        />
      );
    };

    return (
      <Table
        className={cn("w-full min-w-full", className)}
        wrapperClassName={cn(
          !hasPagination && "crm-table-no-pagination",
          containerClassName,
          wrapperClassName
        )}
      >
        <TableHeader>
          <TableRow className="h-10 hover:bg-transparent">
            {columns.map((column, index) => {
              const alignClass =
                column.align === "right"
                  ? "text-right"
                  : column.align === "center"
                  ? "text-center"
                  : "text-left";
              return (
                <TableHead
                  key={index}
                  className={cn(alignClass, column.headerClassName, column.className)}
                >
                  {typeof column.header === "string" ? (
                    <DataTableColumnHeader
                      title={column.header}
                      align={column.align ?? "left"}
                      sortable={column.sortable}
                      sortDirection={column.sortDirection}
                      onSort={column.onSort}
                    />
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>

        <TableBody aria-busy={isLoading || undefined}>
          {isLoading ? (
            Array.from({ length: loadingRows }).map((_, rIdx) => {
              const skeletonRowHeight =
                density === "compact"
                  ? "h-11"
                  : density === "comfortable"
                  ? "h-16 sm:h-18"
                  : "h-13 sm:h-14";
              return (
              <TableRow key={`skeleton-row-${rIdx}`} className={cn(skeletonRowHeight, "hover:bg-transparent")}>
                {columns.map((column, cIdx) => (
                  <TableCell key={`skeleton-col-${cIdx}`} className={column.className}>
                    {cIdx === 0 ? (
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-10 w-10 rounded-lg shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <Skeleton className="h-3.5 w-28 max-w-[80%]" />
                          <Skeleton className="h-2.5 w-20 max-w-[60%]" />
                        </div>
                      </div>
                    ) : cIdx === columns.length - 1 ? (
                      <div className="flex items-center justify-end gap-1.5 ml-auto">
                        <Skeleton className="h-8 w-16 rounded-lg" />
                      </div>
                    ) : (
                      <Skeleton className="h-3.5 w-24 max-w-full" />
                    )}
                  </TableCell>
                ))}
              </TableRow>
              );
            })
          ) : isError && data.length === 0 ? (
            <TableRow className="hover:bg-transparent border-0">
              <TableCell colSpan={columns.length} className="p-8 text-center border-0">
                <div role="alert" className="flex flex-col items-center justify-center space-y-3 py-6">
                  <div className="w-10 h-10 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
                    <AlertCircle className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h4 className="text-sm font-semibold text-foreground">Failed to load data</h4>
                  <p className="text-xs text-muted-foreground max-w-sm">
                    {typeof error === "string"
                      ? error
                      : error?.message || "An unexpected error occurred while fetching table records."}
                  </p>
                  {onRetry && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={onRetry}
                      className="gap-2 text-xs font-semibold mt-2"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Try Again</span>
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ) : data.length > 0 ? (
            data.map((item, rowIndex) => {
              const densityClass =
                density === "compact"
                  ? "h-11"
                  : density === "comfortable"
                  ? "h-16 sm:h-18"
                  : "h-13 sm:h-14";

              const rowKey = getRowId
                ? getRowId(item, rowIndex)
                : (item as { id?: string | number } | null | undefined)?.id ?? rowIndex;

              return (
                <TableRow
                  key={rowKey}
                  onClick={() => onRowClick?.(item)}
                  className={cn(
                    densityClass,
                    onRowClick && "cursor-pointer transition-colors hover:bg-muted/30",
                    typeof rowClassName === "function" ? rowClassName(item) : rowClassName
                  )}
                >
                  {columns.map((column, colIndex) => {
                    const cellAlignClass =
                      column.align === "right"
                        ? "text-right"
                        : column.align === "center"
                        ? "text-center"
                        : undefined;
                    return (
                      <TableCell key={colIndex} className={cn(column.className, cellAlignClass)}>
                        {column.cell(item)}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })
          ) : (
            <TableRow className="hover:bg-transparent border-0">
              <TableCell
                colSpan={columns.length}
                className="p-4 text-center text-muted-foreground border-0"
              >
                {renderEmptyState()}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    );
  }

  // Otherwise, render compound table container
  return (
    <Table
      className={className}
      wrapperClassName={cn(
        !hasPagination && "crm-table-no-pagination",
        containerClassName,
        wrapperClassName
      )}
    >
      {children}
    </Table>
  );
}

export const CRMTableHeader = ({
  children,
  className,
  ...props
}: React.ComponentProps<typeof TableHeader>) => (
  <TableHeader className={className} {...props}>
    {children}
  </TableHeader>
);

export const CRMTableBody = ({
  children,
  className,
  ...props
}: React.ComponentProps<typeof TableBody>) => (
  <TableBody className={className} {...props}>
    {children}
  </TableBody>
);

export const CRMTableRow = ({
  children,
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof TableRow>) => (
  <TableRow 
    className={cn(
      onClick && crmTableStyles.rowInteractive,
      className
    )}
    onClick={onClick}
    {...props}
  >
    {children}
  </TableRow>
);

export const CRMTableCell = ({
  children,
  className,
  ...props
}: React.ComponentProps<typeof TableCell>) => (
  <TableCell className={className} {...props}>
    {children}
  </TableCell>
);

export const CRMTableHeaderCell = ({
  children,
  className,
  ...props
}: React.ComponentProps<typeof TableHead>) => (
  <TableHead
    className={cn("group", className)}
    {...props}
  >
    {children}
  </TableHead>
);













