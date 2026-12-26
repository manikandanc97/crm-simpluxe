"use client";

import { PageEmptyState } from "@/shared/components/EmptyState";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import React, { useState, useCallback } from "react";
import { RotateCcw, Download, Trash2, Building2, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  CRMPageContainer,
  CRMPageHeader,
  CRMTableCard,
  CRMToolbar,
  CRMPagination,
  CRMDeleteDialog,
} from "@/shared/components/crm";
import { FormModal } from "@/shared/components/crm/FormModal";
import { FormSkeleton } from "@/shared/components/skeletons";
import {
  useDeleteCompany,
  useBulkDeleteCompanies,
} from "@/shared/hooks/use-crm";
import {
  useCompaniesData,
  type CompanyItem,
} from "@/features/companies/hooks/use-companies-data";
import { CompaniesDataTable } from "@/features/companies/components/CompaniesDataTable";
import type { SortDirection } from "@/shared/components/DataTableColumnHeader";

const CompanyForm = dynamic(
  () =>
    import("@/features/companies/components/CompanyForm").then((mod) => ({
      default: mod.CompanyForm,
    })),
  { loading: () => <FormSkeleton /> }
);

interface ContactsCompaniesPanelProps {
  isAddModalOpen: boolean;
  onAddModalOpenChange: (open: boolean) => void;
}

export function ContactsCompaniesPanel({
  isAddModalOpen,
  onAddModalOpenChange,
}: ContactsCompaniesPanelProps) {
  const { hasPermission } = useAuth();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [industryFilter, setIndustryFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  } | null>(null);

  const [selectedCompany, setSelectedCompany] = useState<CompanyItem | null>(null);
  const [companyToDelete, setCompanyToDelete] = useState<CompanyItem | null>(null);
  const [isDeletingCompany, setIsDeletingCompany] = useState(false);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const { mutateAsync: deleteCompanyMutate } = useDeleteCompany();
  const { mutateAsync: bulkDeleteCompaniesMutate } = useBulkDeleteCompanies();

  const {
    safeCompanies,
    paginatedCompanies,
    uniqueIndustries,
    totalItems,
    totalPages,
    isLoading,
    isError,
    error,
    refetch,
    exportCSV,
  } = useCompaniesData({
    statusFilter,
    industryFilter,
    search,
    sortConfig,
    currentPage,
    rowsPerPage,
  });

  const handleSearchChange = useCallback((val: string) => {
    setSearch(val);
    setCurrentPage(1);
  }, []);

  const handleStatusChange = useCallback((val: string) => {
    setStatusFilter(val);
    setCurrentPage(1);
  }, []);

  const handleIndustryChange = useCallback((val: string) => {
    setIndustryFilter(val);
    setCurrentPage(1);
  }, []);

  const handleRowsPerPageChange = useCallback((size: number) => {
    setRowsPerPage(size);
    setCurrentPage(1);
  }, []);

  const handleSort = useCallback((key: string, direction: SortDirection) => {
    setSortConfig(direction === null ? null : { key, direction });
  }, []);

  const hasActiveFilters =
    statusFilter !== "ALL" || industryFilter !== "ALL" || search.trim().length > 0;

  const handleClearFilters = useCallback(() => {
    setStatusFilter("ALL");
    setIndustryFilter("ALL");
    setSearch("");
    setCurrentPage(1);
  }, []);

  const handleToggleSelectAll = useCallback(
    (checked: boolean) => {
      if (checked) {
        setSelectedCompanyIds((prev) =>
          Array.from(new Set([...prev, ...paginatedCompanies.map((c) => c.id)]))
        );
      } else {
        const pageIds = new Set(paginatedCompanies.map((c) => c.id));
        setSelectedCompanyIds((prev) => prev.filter((id) => !pageIds.has(id)));
      }
    },
    [paginatedCompanies]
  );

  const handleToggleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedCompanyIds((prev) =>
      checked ? [...prev, id] : prev.filter((item) => item !== id)
    );
  }, []);

  const handleDeleteCompany = async () => {
    if (!companyToDelete) return;
    try {
      setIsDeletingCompany(true);
      await deleteCompanyMutate(companyToDelete.id);
      toast.success(`Company "${companyToDelete.name}" deleted successfully.`);
      setSelectedCompanyIds((prev) => prev.filter((id) => id !== companyToDelete.id));
      setCompanyToDelete(null);
    } catch {
      // Error toast is handled by useDeleteCompany
    } finally {
      setIsDeletingCompany(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedCompanyIds.length === 0) return;
    try {
      setIsBulkDeleting(true);
      await bulkDeleteCompaniesMutate(selectedCompanyIds);
      toast.success(
        `${selectedCompanyIds.length} company account(s) deleted successfully.`
      );
      setSelectedCompanyIds([]);
      setBulkDeleteModalOpen(false);
    } catch {
      // Error toast is handled by useBulkDeleteCompanies
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const isEmpty = !isLoading && !isError && safeCompanies.length === 0;
  const createAction = hasPermission(PERMISSIONS.COMPANIES_CREATE)
    ? { label: "Create Company", icon: Plus, onClick: () => onAddModalOpenChange(true) }
    : undefined;

  return (
    <CRMPageContainer twoStageScroll={!isEmpty} fillContent={isEmpty}>
      <CRMPageHeader
        title="Contacts"
        description="Manage B2B accounts, track pipeline value, and view customer health at the company level."
        icon={Building2}
      >
        {!isEmpty && createAction && (
          <Button onClick={createAction.onClick} className="text-xs font-semibold px-3.5 gap-1.5 shadow-xs cursor-pointer">
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Create Company</span>
          </Button>
        )}
      </CRMPageHeader>
      {isEmpty ? (
        <PageEmptyState icon={Building2} title="No companies yet" description="Add a company to organize its contacts and deals." primaryAction={createAction} />
      ) : (
      <CRMTableCard>
        <CRMToolbar
          searchQuery={search}
          setSearchQuery={handleSearchChange}
          placeholder="Search companies..."
          selectedCount={selectedCompanyIds.length}
          bulkActions={
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setBulkDeleteModalOpen(true)}
              className="h-7 text-xs font-semibold px-2.5 gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete Selected</span>
            </Button>
          }
          filters={
            <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-wrap">
              <Select value={statusFilter} onValueChange={handleStatusChange}>
                <SelectTrigger
                  aria-label="Filter by status"
                  className="h-9 min-w-0 flex-1 sm:flex-none sm:w-[130px] text-xs font-semibold bg-background"
                >
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Status</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                  <SelectItem value="LEAD">Lead</SelectItem>
                </SelectContent>
              </Select>

              <Select value={industryFilter} onValueChange={handleIndustryChange}>
                <SelectTrigger
                  aria-label="Filter by industry"
                  className="h-9 min-w-0 flex-1 sm:flex-none sm:w-[150px] text-xs font-semibold bg-background"
                >
                  <SelectValue placeholder="All Industries" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Industries</SelectItem>
                  {uniqueIndustries.map((ind) => (
                    <SelectItem key={ind} value={ind}>
                      {ind}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="icon"
                onClick={exportCSV}
                aria-label="Export"
                title="Export"
                className="h-9 w-9 shrink-0 cursor-pointer sm:hidden"
              >
                <Download className="w-4 h-4 text-muted-foreground" />
              </Button>
            </div>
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
                  className="flex-1 sm:flex-none gap-1.5 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Reset</span>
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

        <CompaniesDataTable
          companies={paginatedCompanies}
          selectedCompanyIds={selectedCompanyIds}
          onToggleSelectAll={handleToggleSelectAll}
          onToggleSelect={handleToggleSelect}
          sortConfig={sortConfig}
          onSort={handleSort}
          isLoading={isLoading}
          isError={isError}
          error={error}
          onRetry={refetch}
          onEditCompany={(company) => {
            setSelectedCompany(company);
            onAddModalOpenChange(true);
          }}
          onDeleteCompany={(company) => setCompanyToDelete(company)}
          onClearFilters={handleClearFilters}
          emptyPage={currentPage > 1 && totalItems > 0}
          hasActiveFilters={hasActiveFilters}
          search={search}
        />

        <CRMPagination
          loading={isLoading}
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={handleRowsPerPageChange}
          itemName="Companies"
          pageSizeOptions={[10, 20, 50, 100]}
        />
      </CRMTableCard>
      )}

      <CRMDeleteDialog
        mode="single"
        isOpen={Boolean(companyToDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeletingCompany) setCompanyToDelete(null);
        }}
        title="Delete Company?"
        itemName="Company"
        description={
          <>
            Are you sure you want to delete{" "}
            <strong className="text-foreground">
              {companyToDelete?.name || "this company"}
            </strong>
            ?
          </>
        }
        warningText="This action will permanently delete the company account and unlink associated contacts."
        confirmLabel="Delete Company"
        onConfirm={handleDeleteCompany}
        isDeleting={isDeletingCompany}
      />

      <CRMDeleteDialog
        mode="bulk"
        isOpen={bulkDeleteModalOpen}
        onOpenChange={(open) => {
          if (!open && !isBulkDeleting) setBulkDeleteModalOpen(false);
        }}
        title="Delete Selected Companies?"
        itemName="Company"
        selectedCount={selectedCompanyIds.length}
        description={
          <>
            You are about to delete{" "}
            <strong className="text-foreground">{selectedCompanyIds.length}</strong>{" "}
            selected company account(s).
          </>
        }
        warningText="This action cannot be undone. All selected company accounts will be permanently removed."
        confirmLabel={`Delete ${selectedCompanyIds.length} Companies`}
        onConfirm={handleBulkDelete}
        isDeleting={isBulkDeleting}
      />

      <FormModal
        title={selectedCompany ? "Edit Company" : "Create New Company"}
        description={
          selectedCompany
            ? "Update company details."
            : "Add a new company account to your CRM database."
        }
        isOpen={isAddModalOpen && (Boolean(selectedCompany) || Boolean(createAction))}
        onOpenChange={(open) => {
          onAddModalOpenChange(open);
          if (!open) setSelectedCompany(null);
        }}
        size="lg"
      >
        <CompanyForm
          initialData={selectedCompany || undefined}
          onSuccess={() => {
            onAddModalOpenChange(false);
            setSelectedCompany(null);
            refetch();
          }}
          onCancel={() => {
            onAddModalOpenChange(false);
            setSelectedCompany(null);
          }}
        />
      </FormModal>
    </CRMPageContainer>
  );
}
