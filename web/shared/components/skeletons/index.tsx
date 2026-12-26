import React from "react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { CardContent, CardHeader } from "@/shared/ui/card";
import { Skeleton } from "@/shared/ui/skeleton";
import { cn } from "@/shared/lib/utils";
import { crmLayout } from "@/shared/lib/design-system";

/* -------------------------------------------------------------------------- */
/*                                DASHBOARD & WIDGETS                         */
/* -------------------------------------------------------------------------- */

export function DashboardWidgetSkeleton({
  rows = 3,
  showHeader = true,
  className,
}: {
  rows?: number;
  showHeader?: boolean;
  className?: string;
}) {
  return (
    <CRMCard noPadding className={cn("h-full flex flex-col min-h-[260px]", className)}>
      {showHeader && (
        <CardHeader className="flex flex-row items-center justify-between p-5 border-b border-border/40">
          <div className="flex min-w-0 items-center gap-3">
            <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
            <div className="min-w-0 space-y-1.5">
              <Skeleton className="h-4 w-28 max-w-full" />
              <Skeleton className="h-2.5 w-16 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-7 w-16 rounded-lg shrink-0" />
        </CardHeader>
      )}
      <CardContent className="p-5 flex-1 space-y-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3.5">
            <Skeleton className="w-9 h-9 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5 min-w-0">
              <Skeleton className="h-3.5 w-3/4 max-w-[200px]" />
              <Skeleton className="h-2.5 w-1/2 max-w-[140px]" />
            </div>
            <Skeleton className="h-6 w-14 rounded-full shrink-0" />
          </div>
        ))}
      </CardContent>
    </CRMCard>
  );
}

export function MetricCardSkeleton({ className }: { className?: string } = {}) {
  return (
    <div
      className={cn(
        "p-4 sm:p-5 flex flex-col justify-between min-h-[140px] rounded-2xl border border-border/50 bg-card/60 relative overflow-hidden",
        className
      )}
    >
      {/* Top Row: Icon on left + Trend on right */}
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="size-6 shrink-0 rounded-lg sm:size-10" />
        <Skeleton className="h-5 w-14 rounded-full shrink-0" />
      </div>
      {/* Bottom Row: Title + Hero Value on left, Sparkline on right */}
      <div className="mt-3 flex items-end justify-between gap-2 sm:mt-4">
        <div className="min-w-0 space-y-1.5 flex-1">
          <Skeleton className="h-3.5 w-24 max-w-full" />
          <Skeleton className="h-6 w-16 max-w-full sm:h-7 sm:w-28" />
        </div>
        <Skeleton className="mb-0.5 hidden h-6 w-16 shrink-0 rounded-md sm:block" />
      </div>
    </div>
  );
}



/* -------------------------------------------------------------------------- */
/*                                   CHARTS                                   */
/* -------------------------------------------------------------------------- */

export type ChartSkeletonType = "bar" | "line" | "area" | "donut" | "pie" | "funnel";

export function ChartSkeleton({
  height = 280,
  type = "area",
  className,
}: {
  height?: number | string;
  type?: ChartSkeletonType;
  className?: string;
}) {
  const heightStyle = typeof height === "number" ? `${height}px` : height;

  if (type === "donut" || type === "pie") {
    return (
      <div
        className={cn("w-full flex items-center justify-center p-6", className)}
        style={{ height: heightStyle }}
      >
        <div className="relative flex items-center justify-center">
          <div className="w-44 h-44 rounded-full border-[18px] border-muted/30 flex items-center justify-center">
            <div className="space-y-1.5 text-center flex flex-col items-center">
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-3 w-12" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (type === "funnel") {
    return (
      <div
        className={cn("w-full flex flex-col justify-center gap-3 p-6", className)}
        style={{ height: heightStyle }}
      >
        {[100, 80, 60, 42, 25].map((widthPct, i) => (
          <div key={i} className="flex items-center gap-3 w-full">
            <Skeleton className="h-3 w-16 shrink-0" />
            <div className="flex-1 flex justify-center">
              <Skeleton
                className="h-8 rounded-lg"
                style={{ width: `${widthPct}%` }}
              />
            </div>
            <Skeleton className="h-3 w-10 shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  if (type === "bar") {
    return (
      <div className={cn("w-full flex flex-col justify-end p-4", className)} style={{ height: heightStyle }}>
        <div className="flex items-end justify-between gap-3 h-full pb-2 border-b border-border/40">
          {[45, 75, 55, 90, 65, 80, 40, 85, 60, 95, 70, 50].map((h, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
              <Skeleton
                className="w-full max-w-[28px] rounded-t-md"
                style={{ height: `${h}%` }}
              />
            </div>
          ))}
        </div>
        <div className="flex justify-between pt-2">
          {["Jan", "Mar", "May", "Jul", "Sep", "Nov"].map((m, i) => (
            <Skeleton key={i} className="h-2.5 w-7" />
          ))}
        </div>
      </div>
    );
  }

  // Default: Line / Area Chart
  return (
    <div className={cn("w-full flex flex-col justify-between p-4", className)} style={{ height: heightStyle }}>
      <div className="flex-1 w-full relative flex items-end pb-3 border-b border-border/40">
        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-40">
          <div className="border-b border-dashed border-border" />
          <div className="border-b border-dashed border-border" />
          <div className="border-b border-dashed border-border" />
          <div className="border-b border-dashed border-border" />
        </div>
        <div className="w-full flex items-end gap-1.5 h-full z-10">
          {[35, 50, 42, 68, 55, 72, 60, 85, 75, 92, 80, 65].map((h, i) => (
            <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
              <div
                className="w-2 h-2 rounded-full bg-muted-foreground/30 mb-1"
                style={{ marginBottom: `${Math.max(0, h - 10)}%` }}
              />
              <Skeleton className="w-full rounded-t-sm opacity-60" style={{ height: `${h}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-between pt-3">
        {["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"].map((w, i) => (
          <Skeleton key={i} className="h-2.5 w-6" />
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               TABLES & LISTS                               */
/* -------------------------------------------------------------------------- */

export function TableCellSkeleton({ variant }: {
  variant?: "checkbox" | "avatar" | "actions";
}) {
  switch (variant) {
    case "checkbox":
      return <Skeleton className="mx-auto size-4 rounded-xs" />;
    case "avatar":
      return (
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-28 max-w-full" />
            <Skeleton className="h-2.5 w-20 max-w-full" />
          </div>
        </div>
      );
    case "actions":
      return <Skeleton className="ml-auto size-8 rounded-lg" />;
    default:
      return <Skeleton className="h-3.5 w-24 max-w-full" />;
  }
}

function TableRowSkeleton({
  cols,
  hasAvatar,
  selectable,
  primaryColumnClassName,
}: {
  cols: number;
  hasAvatar: boolean;
  selectable: boolean;
  primaryColumnClassName: string;
}) {
  return (
    <tr className="h-13 border-b border-border/40 sm:h-14">
      {Array.from({ length: cols }).map((_, i) => {
        const checkbox = selectable && i === 0;
        const avatar = hasAvatar && i === Number(selectable);
        return (
          <td key={i} className={cn("px-4 py-1.5 sm:py-2", checkbox && "w-12 pl-3 pr-0", avatar && primaryColumnClassName)}>
            <TableCellSkeleton variant={checkbox ? "checkbox" : avatar ? "avatar" : i === cols - 1 ? "actions" : undefined} />
          </td>
        );
      })}
    </tr>
  );
}

export function PaginationSkeleton({ className }: { className?: string } = {}) {
  return (
    <div className="@container shrink-0" aria-hidden="true">
      <div className={cn(crmLayout.pagination, className)}>
        <div className={crmLayout.paginationRange}>
          <Skeleton className="h-3 w-24 @min-[40rem]:w-40" />
          <div className="flex items-center gap-1.5 @min-[40rem]:hidden">
            <Skeleton className="h-3 w-8" />
            <Skeleton className="h-8 w-16" />
          </div>
        </div>
        <div className={crmLayout.paginationControls}>
          <div className="hidden items-center gap-2 @min-[40rem]:flex">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-18" />
          </div>
          <div className={crmLayout.paginationPages}>
            <Skeleton className="h-3 w-16" />
            <div className="flex items-center gap-1">
              {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="size-8" />)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  cols = 6,
  showPagination = true,
  hasAvatar = true,
  selectable = false,
  primaryColumnClassName = "min-w-48",
  bordered = false,
}: {
  rows?: number;
  cols?: number;
  showPagination?: boolean;
  hasAvatar?: boolean;
  selectable?: boolean;
  primaryColumnClassName?: string;
  bordered?: boolean;
}) {
  return (
    <div
      aria-busy="true"
      className={cn(
        "flex w-full min-h-0 min-w-0 flex-1 flex-col",
        bordered && "overflow-hidden rounded-xl border border-border bg-card"
      )}
    >
      <div className="w-full flex-1 min-h-0 overflow-auto">
        <table className="w-full min-w-full border-collapse" aria-hidden="true">
          <thead className="sticky top-0">
            <tr className="h-10 border-b border-border bg-muted">
              {Array.from({ length: cols }).map((_, i) => (
                <th key={i} className={cn("px-4 py-2 text-left whitespace-nowrap", selectable && i === 0 && "pl-3 pr-0")}>
                  {selectable && i === 0 ? <TableCellSkeleton variant="checkbox" /> : <Skeleton className="h-3 w-20" />}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40 text-xs">
            {Array.from({ length: rows }).map((_, i) => (
              <TableRowSkeleton
                key={i}
                cols={cols}
                hasAvatar={hasAvatar}
                selectable={selectable}
                primaryColumnClassName={primaryColumnClassName}
              />
            ))}
          </tbody>
        </table>
      </div>

      {showPagination && <PaginationSkeleton />}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                PAGE HEADERS                                */
/* -------------------------------------------------------------------------- */

export function PageHeaderSkeleton() {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-7 w-48 max-w-full sm:w-64" />
          <Skeleton className="h-5 w-16 rounded-md sm:w-20" />
        </div>
        <Skeleton className="h-3.5 w-60 max-w-full sm:w-96" />
      </div>
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-9 flex-1 sm:w-24 sm:flex-none" />
        <Skeleton className="h-9 flex-1 sm:w-32 sm:flex-none" />
      </div>
    </div>
  );
}

export type ToolbarSkeletonProps = {
  filterRows?: readonly (readonly string[])[];
  mobileExport?: "search" | "filters";
  desktopActionClassName?: string;
};

export function ToolbarSkeleton({
  filterRows = [["sm:w-32", "sm:w-36"]],
  mobileExport,
  desktopActionClassName,
}: ToolbarSkeletonProps = {}) {
  return (
    <div className="crm-toolbar shrink-0" aria-hidden="true">
      <div className={crmLayout.toolbarSearch}>
        <Skeleton className="h-9 min-w-0 flex-1" />
        {mobileExport === "search" && <Skeleton className="size-9 shrink-0 sm:hidden" />}
      </div>
      <div className={crmLayout.toolbarControls}>
        <div className={crmLayout.toolbarFilters}>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            {filterRows.map((filters, rowIndex) => (
              <div key={rowIndex} className="flex items-center gap-2 sm:contents">
                {filters.map((width, index) => (
                  <Skeleton key={index} className={cn("h-9 min-w-0 flex-1 sm:flex-none", width)} />
                ))}
                {mobileExport === "filters" && rowIndex === filterRows.length - 1 && (
                  <Skeleton className="size-9 shrink-0 sm:hidden" />
                )}
              </div>
            ))}
          </div>
        </div>
        {(mobileExport || desktopActionClassName) && (
          <Skeleton className={cn("ml-auto hidden h-9 w-9 shrink-0 sm:block", desktopActionClassName)} />
        )}
      </div>
    </div>
  );
}





/* -------------------------------------------------------------------------- */
/*                                FORMS & MODALS                              */
/* -------------------------------------------------------------------------- */

export function FormSkeleton() {
  return (
    <div className="space-y-5">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      ))}
      <div className="pt-4 flex justify-end gap-3">
        <Skeleton className="h-10 w-24 rounded-xl" />
        <Skeleton className="h-10 w-28 rounded-xl" />
      </div>
    </div>
  );
}

export function QuoteFormSkeleton({ editing = false }: { editing?: boolean } = {}) {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true">
      <span role="status" className="sr-only">Loading quotation editor</span>
      <div className="grid flex-1 min-w-0 items-start gap-5 pb-5 xl:grid-cols-12">
        <div className="min-w-0 space-y-5 xl:col-span-8">
          <QuotationFormSectionSkeleton>
            <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-7 w-52 max-w-full" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1].map((index) => (
                <div key={index} className="space-y-2">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
            </div>
          </QuotationFormSectionSkeleton>
          {editing && <QuotationFormSectionSkeleton><Skeleton className="h-32 w-full" /></QuotationFormSectionSkeleton>}
        </div>
        <aside className="xl:col-span-4">
          <QuotationFormSectionSkeleton>
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-16 w-full" />
          </QuotationFormSectionSkeleton>
        </aside>
      </div>
      <div className="mt-auto flex justify-end gap-2 rounded-xl border border-border bg-card px-4 py-3 sm:px-5">
        {editing && <Skeleton className="h-9 w-28" />}
        <Skeleton className="h-9 w-24" />
      </div>
    </div>
  );
}

function QuotationFormSectionSkeleton({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3.5 sm:px-6 sm:py-4">
        <Skeleton className="size-8 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <Skeleton className="h-4 w-40 max-w-full" />
          <Skeleton className="h-3 w-56 max-w-full" />
        </div>
      </div>
      <div className="space-y-4 p-4 sm:p-6">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                KANBAN BOARD                                */
/* -------------------------------------------------------------------------- */

export function KanbanSkeleton() {
  return (
    <div className="kanban-board-scroll flex min-h-0 min-w-0 flex-1 items-stretch gap-3.5 overflow-x-auto overflow-y-hidden pb-2 lg:grid lg:grid-cols-4">
      <span role="status" className="sr-only">Loading deals</span>
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="flex h-full min-w-[260px] shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-muted/40 lg:min-w-0"
        >
          <div className="shrink-0 border-b border-border/40 px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Skeleton className="size-2 rounded-full" />
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-5 w-7 rounded-full" />
              </div>
              <Skeleton className="size-6" />
            </div>
            <Skeleton className="mt-2 h-4 w-20" />
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-hidden p-3">
            {Array.from({ length: 3 }).map((_, j) => (
              <CRMCard key={j} className="p-3 space-y-3 border-border/60">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <div className="flex justify-between items-center pt-2 border-t border-border/40">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-6 w-6 rounded-full" />
                </div>
              </CRMCard>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                GENERIC CARDS & DETAILS                     */
/* -------------------------------------------------------------------------- */

export function CardSkeleton({ className }: { className?: string } = {}) {
  return (
    <CRMCard className={cn("p-6 space-y-4", className)}>
      <div className="flex items-center gap-4">
        <Skeleton className="h-12 w-12 rounded-xl shrink-0" />
        <div className="space-y-2 flex-1">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <div className="space-y-2 pt-2">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-5/6" />
      </div>
      <div className="pt-4 flex gap-2.5">
        <Skeleton className="h-8 w-20 rounded-lg" />
        <Skeleton className="h-8 w-20 rounded-lg" />
      </div>
    </CRMCard>
  );
}



export function CalendarSkeleton() {
  return (
    <CRMCard className="p-6">
      <div className="flex justify-between items-center mb-6">
        <Skeleton className="h-8 w-48 rounded-xl" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-9 rounded-xl" />
          <Skeleton className="h-9 w-9 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px bg-border/60 rounded-2xl overflow-hidden border border-border/60">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={`header-${i}`} className="bg-muted/40 p-3 text-center border-b border-border/50">
            <Skeleton className="h-3.5 w-8 mx-auto" />
          </div>
        ))}
        {Array.from({ length: 35 }).map((_, i) => (
          <div key={`day-${i}`} className="bg-card min-h-[110px] p-2.5 space-y-2">
            <Skeleton className="h-3.5 w-5 ml-auto" />
            {i % 4 === 0 && <Skeleton className="h-5 w-full rounded-md" />}
            {i % 7 === 0 && <Skeleton className="h-5 w-full rounded-md" />}
          </div>
        ))}
      </div>
    </CRMCard>
  );
}


