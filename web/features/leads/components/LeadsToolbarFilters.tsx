"use client";

import { Download, RotateCcw } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { LEAD_SOURCE_OPTIONS } from "@/shared/types/lead";
import { LeadSourceBadge } from "@/shared/components/LeadSourceBadge";
import type { ContactTypeFilter } from "@/features/leads/hooks/use-leads-url-state";

interface LeadsToolbarFiltersProps {
  typeFilter: ContactTypeFilter;
  statusFilter: string;
  sourceFilter: string;
  onTypeChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onSourceChange: (value: string) => void;
  onExport: () => void;
}

export function LeadsToolbarFilters({
  typeFilter,
  statusFilter,
  sourceFilter,
  onTypeChange,
  onStatusChange,
  onSourceChange,
  onExport,
}: LeadsToolbarFiltersProps) {
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
      {/* Record Type Filter (All / Leads / Customers) */}
      <Select
        value={typeFilter === "inactive" ? "ALL" : typeFilter}
        onValueChange={onTypeChange}
      >
        <SelectTrigger
          aria-label="Filter by type"
          className="h-9 w-full sm:w-[135px] text-xs font-semibold bg-background"
        >
          <SelectValue placeholder="All Types" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All Types</SelectItem>
          <SelectItem value="lead">Leads Only</SelectItem>
          <SelectItem value="customer">Customers Only</SelectItem>
        </SelectContent>
      </Select>

      {/* Status Filter */}
      <Select value={statusFilter} onValueChange={onStatusChange}>
        <SelectTrigger
          aria-label="Filter by status"
          className="h-9 w-full sm:w-[140px] text-xs font-semibold bg-background"
        >
          <SelectValue placeholder="All Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All Status</SelectItem>
          <SelectItem value="new">New</SelectItem>
          <SelectItem value="contacted">Contacted</SelectItem>
          <SelectItem value="proposal_sent">Proposal Sent</SelectItem>
          <SelectItem value="won">Won / Converted</SelectItem>
          <SelectItem value="lost">Lost / Inactive</SelectItem>
          <SelectItem value="active">Active</SelectItem>
        </SelectContent>
      </Select>

      {/* Lead Source Filter + Mobile Export Icon */}
      <div className="col-span-2 flex items-center gap-2 sm:contents">
        {typeFilter !== "customer" && (
          <Select value={sourceFilter} onValueChange={onSourceChange}>
            <SelectTrigger
              aria-label="Filter by source"
              className="h-9 min-w-0 flex-1 w-full sm:w-[150px] sm:flex-none text-xs font-semibold bg-background"
            >
              <SelectValue placeholder="All Sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Sources</SelectItem>
              {LEAD_SOURCE_OPTIONS.map((source) => (
                <SelectItem key={source} value={source}>
                  <LeadSourceBadge source={source} className="whitespace-nowrap" />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button
          variant="outline"
          size="icon"
          onClick={onExport}
          aria-label="Export"
          title="Export"
          className="ml-auto shrink-0 cursor-pointer sm:hidden"
        >
          <Download className="w-4 h-4 text-muted-foreground" />
        </Button>
      </div>
    </div>
  );
}

interface LeadsToolbarActionsProps {
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onExport: () => void;
}

export function LeadsToolbarActions({
  hasActiveFilters,
  onClearFilters,
  onExport,
}: LeadsToolbarActionsProps) {
  return (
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
          onClick={onClearFilters}
          className="flex-1 sm:flex-none gap-1.5 text-xs font-semibold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-muted-foreground" />
          <span>Reset Filters</span>
        </Button>
      )}
      <Button
        variant="outline"
        onClick={onExport}
        className="hidden sm:inline-flex gap-1.5 text-xs font-semibold cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-muted-foreground" />
        <span>Export</span>
      </Button>
    </div>
  );
}
