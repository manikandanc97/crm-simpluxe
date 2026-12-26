"use client";

import React, { useEffect, useRef } from "react";
import { Search, Filter, X } from "lucide-react";
import { Input } from "@/shared/ui/input";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { ViewToggle, ViewOption } from "./ViewToggle";
import { AppIcon } from "@/shared/components/icons/app-icon";

export interface CRMToolbarProps {
  searchQuery?: string;
  setSearchQuery?: (val: string) => void;
  placeholder?: string;
  onFilterClick?: () => void;
  filterCount?: number;
  /** Explicit slot for filter chips or filter dropdowns */
  filters?: React.ReactNode;
  /** Explicit slot for grouped filters / popovers */
  filterGroups?: React.ReactNode;
  /** Bulk action controls when rows are selected */
  bulkActions?: React.ReactNode;
  selectedCount?: number;
  /** Optional action button shown beside the search input on mobile (< sm) */
  mobileSearchAction?: React.ReactNode;
  /** Right-side action buttons */
  actions?: React.ReactNode;
  viewMode?: string;
  setViewMode?: (mode: string) => void;
  viewOptions?: readonly ViewOption[] | ViewOption[];
  children?: React.ReactNode;
  className?: string;
  sticky?: boolean;
}

export const CRMToolbar = ({
  searchQuery = "",
  setSearchQuery,
  placeholder = "Search…",
  onFilterClick,
  filterCount,
  filters,
  filterGroups,
  bulkActions,
  selectedCount = 0,
  mobileSearchAction,
  actions,
  viewMode,
  setViewMode,
  viewOptions,
  children,
  className,
  sticky = false,
}: CRMToolbarProps) => {
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toolbarRef.current) return;
    const updateHeight = () => {
      if (toolbarRef.current) {
        const height = toolbarRef.current.offsetHeight;
        document.documentElement.style.setProperty("--crm-toolbar-h", `${height}px`);
      }
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(toolbarRef.current);
    return () => ro.disconnect();
  }, []);

  const hasSearch = typeof setSearchQuery === "function";
  const hasFilterControls = Boolean(onFilterClick || filters || filterGroups);
  const hasRightControls = Boolean(
    actions || children || (viewMode && setViewMode && viewOptions && viewOptions.length > 1)
  );

  return (
    <div
      ref={toolbarRef}
      className={cn(
        "crm-toolbar",
        sticky && "sticky top-0 z-30 bg-card",
        className
      )}
    >
      {/* ── SEARCH (Full width row on mobile, inline left on sm+) ── */}
      {hasSearch && (
        <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-1 sm:max-w-xs md:max-w-sm sm:min-w-[200px]">
          <div className="relative flex-1 min-w-0 group">
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors pointer-events-none">
              <AppIcon icon={Search} name="search" size={15} />
            </div>
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={placeholder}
              aria-label={placeholder}
              className={cn(
                "h-9 text-xs border-border/80 bg-muted/40 pl-9 shadow-none focus-visible:border-primary focus-visible:bg-background transition-colors",
                searchQuery && "pr-8"
              )}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 cursor-pointer size-6 inline-flex items-center justify-center"
                aria-label="Clear search"
              >
                <AppIcon icon={X} name="close" size={13} />
              </button>
            )}
          </div>
          {mobileSearchAction && (
            <div className="shrink-0 sm:hidden">{mobileSearchAction}</div>
          )}
        </div>
      )}

      {/* ── CONTROLS ROW: Filters left + Bulk / Actions right (same row on mobile & desktop) ── */}
      {(hasFilterControls || (selectedCount > 0 && bulkActions) || hasRightControls) && (
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-1">
          {hasFilterControls && (
            <div className="flex flex-1 min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-none has-[>.w-full]:w-full has-[>.w-full]:flex-none sm:has-[>.w-full]:w-auto">
              {onFilterClick && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onFilterClick}
                  className="h-9 gap-1.5 text-xs font-semibold shrink-0"
                >
                  <AppIcon icon={Filter} name="filter" size={14} />
                  <span>Filters</span>
                  {filterCount !== undefined && filterCount > 0 && (
                    <span className="ml-1 rounded-full bg-primary/15 px-1.5 py-0.5 text-xs leading-none font-semibold text-primary tabular-nums">
                      {filterCount}
                    </span>
                  )}
                </Button>
              )}

              {filters}
              {filterGroups}
            </div>
          )}

          {/* ── BULK ACTIONS (if items selected) ── */}
          {selectedCount > 0 && bulkActions && (
            <div className="flex items-center gap-2 px-2 py-1 rounded-lg bg-muted/60 text-xs font-medium text-foreground">
              <span className="font-semibold text-primary">{selectedCount} selected</span>
              <div className="h-4 w-px bg-border mx-1" />
              {bulkActions}
            </div>
          )}

          {/* ── RIGHT CONTROLS / VIEW MODE / ACTIONS ── */}
          {hasRightControls && (
            <div className="flex flex-wrap items-center gap-2 ml-auto sm:justify-end has-[>.hidden:only-child]:hidden sm:has-[>.hidden:only-child]:flex">
              {actions}
              {children}

              {viewMode && setViewMode && viewOptions && viewOptions.length > 1 && (
                <ViewToggle
                  viewMode={viewMode}
                  setViewMode={setViewMode}
                  options={viewOptions}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
