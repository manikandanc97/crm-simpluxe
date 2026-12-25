"use client";

import React, { useMemo } from "react";
import {
  AlertTriangle,
  Eye,
  FolderKanban,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  CRMDataTable,
  type CRMDataTableColumn,
} from "@/shared/components/crm/CRMDataTable";
import { CRMActionMenu } from "@/shared/components/crm/CRMActionMenu";
import { StatusBadge, type StatusVariant } from "@/shared/components/StatusBadge";
import type { SortDirection } from "@/shared/components/DataTableColumnHeader";
import { Progress } from "@/shared/ui/progress";
import { cn } from "@/shared/lib/utils";
import { getOrgAvatarColor } from "@/shared/utils/avatar-colors";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import type {
  DerivedProjectPaymentStatus,
  ListProjectsParams,
  ProjectRecord,
  ProjectStatus,
} from "@/shared/types/project";
import {
  getPaymentProgressPercent,
  PAYMENT_STATUS_META,
  PROJECT_STATUS_META,
  TAX_BASIS_META,
  toMoneyNumber,
} from "../utils/project-display";

function getProjectStatusVariant(status: ProjectStatus): StatusVariant {
  switch (status) {
    case "COMPLETED":
    case "CLOSED":
      return "success";
    case "IN_PROGRESS":
      return "info";
    case "CLIENT_REVIEW":
      return "purple";
    case "ON_HOLD":
      return "warning";
    case "CANCELLED":
      return "destructive";
    case "NOT_STARTED":
    default:
      return "neutral";
  }
}

function getPaymentStatusVariant(
  status: DerivedProjectPaymentStatus
): StatusVariant {
  switch (status) {
    case "PAID":
      return "success";
    case "PARTIALLY_PAID":
      return "info";
    case "PENDING":
    case "UNSPECIFIED_TAX_BASIS":
      return "warning";
    case "UNBILLED":
    default:
      return "neutral";
  }
}

interface ProjectsDataTableProps {
  projects: ProjectRecord[];
  loading: boolean;
  canViewFinancials: boolean;
  canEdit: boolean;
  canDelete: boolean;
  sortBy: ListProjectsParams["sortBy"];
  sortOrder: "asc" | "desc";
  onSort: (
    field: NonNullable<ListProjectsParams["sortBy"]>,
    dir: "asc" | "desc" | null
  ) => void;
  onEdit: (project: ProjectRecord) => void;
  onView: (project: ProjectRecord) => void;
  onDelete: (project: ProjectRecord) => void;
  hasActiveFilters: boolean;
  emptyPage: boolean;
  search: string;
  onClearFilters: () => void;
}

export function ProjectsDataTable({
  projects,
  loading,
  canViewFinancials,
  canEdit,
  canDelete,
  sortBy,
  sortOrder,
  onSort,
  onEdit,
  onView,
  onDelete,
  hasActiveFilters,
  emptyPage,
  search,
  onClearFilters,
}: ProjectsDataTableProps) {
  const sortDirection = useMemo(
    () =>
      (field: NonNullable<ListProjectsParams["sortBy"]>): SortDirection =>
        sortBy === field ? sortOrder : null,
    [sortBy, sortOrder]
  );

  const columns = useMemo<CRMDataTableColumn<ProjectRecord>[]>(() => {
    const cols: CRMDataTableColumn<ProjectRecord>[] = [
      // 1. Project
      {
        header: "Project",
        sortable: true,
        sortDirection: sortDirection("name"),
        onSort: (dir) => onSort("name", dir),
        cell: (project) => {
          const color = getOrgAvatarColor(project.name || "Project");
          const isUnspecified = project.taxBasis === "UNSPECIFIED";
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
                <FolderKanban className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onView(project);
                  }}
                  className="font-bold text-sm text-foreground hover:text-emerald-600 transition-colors cursor-pointer truncate block text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xs"
                >
                  {project.name}
                </button>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] text-muted-foreground truncate">
                    {project.deal?.name ? `Deal: ${project.deal.name}` : "No linked deal"}
                  </span>
                  {canViewFinancials && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full border shrink-0",
                        isUnspecified
                          ? "bg-warning/15 text-warning-foreground border-warning/30"
                          : "bg-muted text-muted-foreground border-border/50"
                      )}
                    >
                      {isUnspecified && <AlertTriangle className="size-2.5 shrink-0" />}
                      {TAX_BASIS_META[project.taxBasis].shortLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        },
        className: "w-[32%] min-w-[320px] px-5 py-3.5",
        headerClassName: "w-[32%] min-w-[320px] px-5 py-3.5",
      },
    ];

    if (canViewFinancials) {
      cols.push(
        // 2. Contract
        {
          header: "Contract",
          sortable: true,
          sortDirection: sortDirection("contractValue"),
          onSort: (dir) => onSort("contractValue", dir),
          cell: (project) => (
            <CurrencyValue
              value={toMoneyNumber(project.financials?.contractValue ?? project.contractValue)}
              currency={project.currency || "INR"}
              className="font-bold text-foreground text-xs font-mono whitespace-nowrap"
            />
          ),
          className: "px-3 py-3.5 whitespace-nowrap",
          headerClassName: "px-3 py-3.5 whitespace-nowrap",
        },

        // 3. Received
        {
          header: "Received",
          sortable: true,
          sortDirection: sortDirection("receivedAmount"),
          onSort: (dir) => onSort("receivedAmount", dir),
          cell: (project) => {
            const received = toMoneyNumber(project.financials?.receivedAmount);
            return received > 0 ? (
              <CurrencyValue
                value={received}
                currency={project.currency || "INR"}
                className="font-semibold text-emerald-600 text-xs font-mono whitespace-nowrap"
              />
            ) : (
              <span className="font-semibold text-emerald-600 text-xs font-mono whitespace-nowrap">
                —
              </span>
            );
          },
          className: "px-3 py-3.5 whitespace-nowrap",
          headerClassName: "px-3 py-3.5 whitespace-nowrap",
        },

        // 4. Balance
        {
          header: "Balance",
          sortable: true,
          sortDirection: sortDirection("outstandingAmount"),
          onSort: (dir) => onSort("outstandingAmount", dir),
          cell: (project) => {
            const fin = project.financials;
            if (!fin || fin.taxBasisAmbiguous) {
              return canEdit ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(project);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-900 hover:underline whitespace-nowrap cursor-pointer"
                >
                  <AlertTriangle className="size-3 shrink-0" />
                  Set GST basis
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 whitespace-nowrap">
                  <AlertTriangle className="size-3 shrink-0" />
                  Set GST basis
                </span>
              );
            }
            return (
              <CurrencyValue
                value={toMoneyNumber(fin.remainingContractAmount)}
                currency={project.currency || "INR"}
                className="font-bold text-foreground text-xs font-mono whitespace-nowrap"
              />
            );
          },
          className: "px-3 py-3.5 whitespace-nowrap",
          headerClassName: "px-3 py-3.5 whitespace-nowrap",
        },

        // 5. Payment Progress & Payment Status
        {
          header: "Payment",
          cell: (project) => {
            const fin = project.financials;
            if (!fin) {
              return <span className="text-xs text-muted-foreground">—</span>;
            }
            const pct = getPaymentProgressPercent(fin);
            return (
              <div className="flex flex-col gap-1.5 min-w-[116px]">
                {fin.paymentStatus !== "UNBILLED" && (
                  <StatusBadge
                    status={PAYMENT_STATUS_META[fin.paymentStatus].label}
                    variant={getPaymentStatusVariant(fin.paymentStatus)}
                  />
                )}
                {pct !== null && (
                  <div className="flex items-center gap-1.5">
                    <Progress
                      value={pct}
                      aria-label={`Payment received: ${pct}%`}
                      className="h-1.5 flex-1 bg-muted"
                    />
                    <span className="text-[10px] font-semibold tabular-nums text-muted-foreground">
                      {pct}%
                    </span>
                  </div>
                )}
              </div>
            );
          },
          className: "px-3 py-3.5",
          headerClassName: "px-3 py-3.5",
        }
      );
    }

    cols.push(
      // 6. Project Status
      {
        header: "Status",
        sortable: true,
        sortDirection: sortDirection("status"),
        onSort: (dir) => onSort("status", dir),
        cell: (project) => (
          <StatusBadge
            status={PROJECT_STATUS_META[project.status].label}
            variant={getProjectStatusVariant(project.status)}
          />
        ),
        className: "px-3 py-3.5 whitespace-nowrap",
        headerClassName: "px-3 py-3.5 whitespace-nowrap",
      },

      // Actions
      {
        header: <span className="sr-only">Actions</span>,
        align: "right",
        cell: (project) => (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-end"
          >
            <CRMActionMenu
              triggerOrientation="vertical"
              items={[
                {
                  label: "View Details",
                  icon: Eye,
                  onClick: () => onView(project),
                },
                ...(canEdit
                  ? [
                      {
                        label: "Edit Project",
                        icon: Pencil,
                        onClick: () => onEdit(project),
                      },
                    ]
                  : []),
                ...(canDelete && project.status !== "CLOSED"
                  ? [
                      {
                        label: "Delete Project",
                        icon: Trash2,
                        variant: "destructive" as const,
                        separatorBefore: true,
                        onClick: () => onDelete(project),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        ),
        className: "w-14 px-3 py-3.5 text-right",
        headerClassName: "w-14 px-3 py-3.5 text-right",
      }
    );

    return cols;
  }, [
    canViewFinancials,
    canEdit,
    canDelete,
    sortDirection,
    onSort,
    onEdit,
    onView,
    onDelete,
  ]);

  return (
    <CRMDataTable
      data={projects}
      columns={columns}
      isLoading={loading}
      onRowClick={onView}
      hasPagination={false}
      rowClassName={() => "group h-16 hover:bg-muted/30 transition-colors"}
      emptyPage={emptyPage}
      emptyIcon={FolderKanban}
      emptyTitle="No projects yet"
      emptyCriteria={search.trim() ? "search" : hasActiveFilters ? "filter" : undefined}
      onResetEmptyCriteria={onClearFilters}
      emptyDescription="Projects created from won deals or added manually appear here."
    />
  );
}
