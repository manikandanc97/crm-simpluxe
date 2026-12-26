"use client";

import { PageEmptyState } from "@/shared/components/EmptyState";
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  List,
  Filter,
  AlertTriangle,
  FolderKanban,
  Plus,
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
import {
  CRMDeleteDialog,
  CRMPageContainer,
  CRMPageHeader,
  CRMPagination,
  CRMTableCard,
  CRMToolbar,
} from "@/shared/components/crm";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useDeleteProject, useProjects } from "@/shared/hooks/use-projects";
import { normalizeRole, PERMISSIONS } from "@/shared/lib/auth/rbac";
import type {
  DerivedProjectPaymentStatus,
  ListProjectsParams,
  ProjectRecord,
  ProjectStatus,
  ProjectTaxBasis,
} from "@/shared/types/project";
import { ProjectsSummaryFooter } from "./ProjectsKpiCards";
import { ProjectsDataTable } from "./ProjectsDataTable";
import { ProjectFormDialog } from "./ProjectFormDialog";

type TaxBasisFilter = Exclude<ProjectTaxBasis, "UNSPECIFIED"> | "ALL";

export function ProjectsPageClient() {
  const router = useRouter();
  const { user, hasPermission } = useAuth();
  const roleKey = normalizeRole(user?.role);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<ProjectStatus | "ALL">("ALL");
  const [paymentStatus, setPaymentStatus] = useState<
    DerivedProjectPaymentStatus | "ALL"
  >("ALL");
  const [taxBasis, setTaxBasis] = useState<TaxBasisFilter>("ALL");
  const [sortBy, setSortBy] =
    useState<NonNullable<ListProjectsParams["sortBy"]>>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectRecord | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const queryParams = useMemo<ListProjectsParams>(
    () => ({
      page,
      limit: rowsPerPage,
      search: debouncedSearch || undefined,
      status,
      paymentStatus: paymentStatus !== "ALL" ? paymentStatus : undefined,
      taxBasis: taxBasis !== "ALL" ? taxBasis : undefined,
      sortBy,
      sortOrder,
    }),
    [page, rowsPerPage, debouncedSearch, status, paymentStatus, taxBasis, sortBy, sortOrder]
  );

  const { data, isPending, isSuccess, isError, refetch } = useProjects(queryParams);
  const deleteMutation = useDeleteProject();

  const canViewFinancials =
    data?.canViewFinancials ??
    (roleKey === "SUPER_ADMIN" || roleKey === "ADMIN" || roleKey === "MANAGER");
  const canEdit = roleKey !== "SUPPORT";
  const canDelete = roleKey === "SUPER_ADMIN" || roleKey === "ADMIN";

  const hasActiveFilters = Boolean(
    debouncedSearch || status !== "ALL" || paymentStatus !== "ALL" || taxBasis !== "ALL"
  );

  const handleSort = (
    field: NonNullable<ListProjectsParams["sortBy"]>,
    dir: "asc" | "desc" | null
  ) => {
    if (!dir) {
      setSortBy("createdAt");
      setSortOrder("desc");
    } else {
      setSortBy(field);
      setSortOrder(dir);
    }
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatus("ALL");
    setPaymentStatus("ALL");
    setTaxBasis("ALL");
    setPage(1);
  };

  const handleConfirmDelete = async () => {
    if (!deletingProject) return;
    try {
      await deleteMutation.mutateAsync(deletingProject.id);
      setDeletingProject(null);
    } catch {
      // Handled via toast
    }
  };

  if (isError && !data) {
    return (
      <CRMPageContainer twoStageScroll>
        <PageErrorState
          title="Failed to load projects"
          description="An error occurred while loading your projects list. Please check your connection and try again."
          onRetry={() => {
            refetch();
          }}
        />
      </CRMPageContainer>
    );
  }

  const isEmpty = isSuccess && !hasActiveFilters && !searchInput.trim() && data?.pagination.total === 0;
  const needsGstBasis = paymentStatus === "UNSPECIFIED_TAX_BASIS";
  const canCreate = hasPermission(PERMISSIONS.PROJECTS_CREATE) &&
    (roleKey === "SUPER_ADMIN" || roleKey === "ADMIN" || roleKey === "MANAGER");

  return (
    <CRMPageContainer twoStageScroll={!isEmpty} fillContent={isEmpty}>
      {/* 1. Canonical Page Header */}
      <CRMPageHeader
        title="Projects"
        description="Track delivery status, milestones, billing, and collections across client engagements."
        icon={FolderKanban}
      />

      {isEmpty ? (
        <PageEmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Projects appear here when you create one or win a deal."
          primaryAction={canCreate ? { label: "Create Project", icon: Plus, href: "/projects/new" } : undefined}
        />
      ) : (
        <>
      {/* 2. GST Basis Warning Banner */}
      {canViewFinancials && (data?.summary?.taxBasisAmbiguousCount ?? 0) > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-4 mt-0.5 shrink-0 text-amber-600" />
            <p className="text-xs sm:text-sm">
              <span className="font-semibold">
                {data?.summary.taxBasisAmbiguousCount} project(s) need a GST basis.
              </span>{" "}
              Balances and settlement status cannot be confirmed until Exclusive or Inclusive GST is selected.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="border-amber-300 bg-white text-amber-900 hover:bg-amber-100 shrink-0"
            onClick={() => {
              setPaymentStatus(needsGstBasis ? "ALL" : "UNSPECIFIED_TAX_BASIS");
              setTaxBasis("ALL");
              setPage(1);
            }}
          >
            {needsGstBasis ? <List aria-hidden="true" /> : <Filter aria-hidden="true" />}
            {needsGstBasis ? "Clear GST Review" : "Review Projects"}
          </Button>
        </div>
      )}

      {/* 3. Full-height projects table */}
      <CRMTableCard>
        <CRMToolbar
          searchQuery={searchInput}
          setSearchQuery={setSearchInput}
          placeholder="Search projects by name, description..."
          filters={
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2.5 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
              <Select
                value={status}
                onValueChange={(v) => {
                  setStatus(v as ProjectStatus | "ALL");
                  setPage(1);
                }}
              >
                <SelectTrigger
                  aria-label="Filter by project status"
                  className="h-9 w-full sm:w-[140px] px-3 rounded-lg bg-background border-border/70 text-xs font-semibold text-foreground shadow-xs focus:ring-2 focus:ring-primary/20 cursor-pointer"
                >
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="text-xs font-medium cursor-pointer">
                    All Status
                  </SelectItem>
                  <SelectItem value="NOT_STARTED" className="text-xs font-medium cursor-pointer">
                    Not Started
                  </SelectItem>
                  <SelectItem value="IN_PROGRESS" className="text-xs font-medium cursor-pointer">
                    In Progress
                  </SelectItem>
                  <SelectItem value="CLIENT_REVIEW" className="text-xs font-medium cursor-pointer">
                    Client Review
                  </SelectItem>
                  <SelectItem value="ON_HOLD" className="text-xs font-medium cursor-pointer">
                    On Hold
                  </SelectItem>
                  <SelectItem value="COMPLETED" className="text-xs font-medium cursor-pointer">
                    Completed
                  </SelectItem>
                  <SelectItem value="CLOSED" className="text-xs font-medium cursor-pointer">
                    Closed
                  </SelectItem>
                  <SelectItem value="CANCELLED" className="text-xs font-medium cursor-pointer">
                    Cancelled
                  </SelectItem>
                </SelectContent>
              </Select>

              {canViewFinancials && (
                <>
                  <Select
                    value={paymentStatus}
                    onValueChange={(v) => {
                      setPaymentStatus(v as DerivedProjectPaymentStatus | "ALL");
                      if (v === "UNSPECIFIED_TAX_BASIS") setTaxBasis("ALL");
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by payment status"
                      className="h-9 w-full sm:w-[150px] px-3 rounded-lg bg-background border-border/70 text-xs font-semibold text-foreground shadow-xs focus:ring-2 focus:ring-primary/20 cursor-pointer"
                    >
                      <SelectValue placeholder="All Payments" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL" className="text-xs font-medium cursor-pointer">
                        All Payments
                      </SelectItem>
                      <SelectItem value="UNSPECIFIED_TAX_BASIS" className="text-xs font-medium cursor-pointer">
                        GST Basis Needed
                      </SelectItem>
                      <SelectItem value="UNBILLED" className="text-xs font-medium cursor-pointer">
                        Unbilled
                      </SelectItem>
                      <SelectItem value="PENDING" className="text-xs font-medium cursor-pointer">
                        Pending
                      </SelectItem>
                      <SelectItem value="PARTIALLY_PAID" className="text-xs font-medium cursor-pointer">
                        Partially Paid
                      </SelectItem>
                      <SelectItem value="PAID" className="text-xs font-medium cursor-pointer">
                        Paid in Full
                      </SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={taxBasis}
                    onValueChange={(v) => {
                      setTaxBasis(v as TaxBasisFilter);
                      if (v !== "ALL" && needsGstBasis) setPaymentStatus("ALL");
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Filter by GST basis"
                      className="h-9 w-full sm:w-[140px] px-3 rounded-lg bg-background border-border/70 text-xs font-semibold text-foreground shadow-xs focus:ring-2 focus:ring-primary/20 cursor-pointer"
                    >
                      <SelectValue placeholder="All GST Bases" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL" className="text-xs font-medium cursor-pointer">
                        All GST Bases
                      </SelectItem>
                      <SelectItem value="EXCLUSIVE_OF_TAX" className="text-xs font-medium cursor-pointer">
                        Exclusive of GST
                      </SelectItem>
                      <SelectItem value="INCLUSIVE_OF_TAX" className="text-xs font-medium cursor-pointer">
                        Inclusive of GST
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )}
            </div>
          }
          actions={
            hasActiveFilters ? (
              <Button
                variant="outline"
                onClick={handleClearFilters}
                className="gap-1.5 text-xs font-semibold cursor-pointer animate-in fade-in zoom-in-95 duration-150"
              >
                <RotateCcw className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span>Reset Filters</span>
              </Button>
            ) : undefined
          }
        />

        <ProjectsDataTable
          projects={data?.projects ?? []}
          loading={isPending}
          canViewFinancials={canViewFinancials}
          canEdit={canEdit}
          canDelete={canDelete}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          onEdit={(project) => {
            setEditingProject(project);
            setFormOpen(true);
          }}
          onView={(project) => router.push(`/projects/${project.id}`)}
          onDelete={(project) => setDeletingProject(project)}
          emptyPage={page > 1 && (data?.pagination.total ?? 0) > 0}
          hasActiveFilters={hasActiveFilters}
          search={debouncedSearch}
          onClearFilters={handleClearFilters}
        />

        <ProjectsSummaryFooter
          summary={data?.summary}
          canViewFinancials={canViewFinancials}
          loading={isPending}
        />

        <CRMPagination
          loading={isPending}
          currentPage={data?.pagination.page ?? page}
          totalPages={data?.pagination.totalPages ?? 1}
          totalItems={data?.pagination.total ?? 0}
          rowsPerPage={rowsPerPage}
          onPageChange={setPage}
          onRowsPerPageChange={(rows) => {
            setRowsPerPage(rows);
            setPage(1);
          }}
          itemName="Projects"
          pageSizeOptions={[10, 20, 50, 100]}
          className="border-t-0"
        />
      </CRMTableCard>

        </>
      )}

      {/* Edit Modal */}
      <ProjectFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        project={editingProject}
        canEditFinancials={canViewFinancials}
      />

      {/* Canonical Delete Dialog */}
      <CRMDeleteDialog
        isOpen={Boolean(deletingProject)}
        onOpenChange={(open) => {
          if (!open) setDeletingProject(null);
        }}
        onConfirm={handleConfirmDelete}
        itemName="Project"
        title="Delete Project"
        description={`Are you sure you want to delete "${deletingProject?.name ?? ""}"? Projects with active invoices, successful payments, or CLOSED status cannot be deleted.`}
        isDeleting={deleteMutation.isPending}
      />
    </CRMPageContainer>
  );
}
