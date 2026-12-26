"use client";

import { PageEmptyState } from "@/shared/components/EmptyState";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import React, { useState, useCallback } from "react";
import {
  Users,
  UserPlus,
  RotateCcw,
  Download,
  Upload,
  Trash2,
} from "lucide-react";
import dynamic from "next/dynamic";
import { Button } from "@/shared/ui/button";
import { toast } from "sonner";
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
  PageErrorState,
  CRMDeleteDialog,
} from "@/shared/components/crm";
import { useCurrency } from "@/shared/hooks/use-currency";
import {
  useDeleteLead,
  useDeleteCustomer,
  useBulkDeleteLeads,
} from "@/shared/hooks/use-crm";
import { FormModal } from "@/shared/components/crm/FormModal";
import { FormSkeleton } from "@/shared/components/skeletons";
import { CompaniesSkeleton } from "@/features/companies/components/CompaniesSkeleton";
import { useContactSettings } from "@/features/leads/hooks/use-lead-settings";
import { useContactsUrlState, type ContactTypeFilter } from "@/features/leads/hooks/use-leads-url-state";
import { LEAD_SOURCE_OPTIONS } from "@/shared/types/lead";
import { LeadSourceBadge } from "@/shared/components/LeadSourceBadge";
import {
  useContactsData,
  type ContactItem,
} from "@/features/leads/hooks/use-leads-data";
import { ContactsDataTable } from "@/features/leads/components/LeadsDataTable";
import type { SortDirection } from "@/shared/components/DataTableColumnHeader";

const ContactsCompaniesPanel = dynamic(
  () =>
    import("@/features/leads/components/LeadsCompaniesPanel").then((mod) => ({
      default: mod.ContactsCompaniesPanel,
    })),
  { loading: () => <CompaniesSkeleton /> }
);

const BulkImportModal = dynamic(
  () =>
    import("@/features/leads/components/BulkImportModal").then((mod) => ({
      default: mod.BulkImportModal,
    })),
  { ssr: false }
);

const ContactForm = dynamic(
  () =>
    import("@/features/leads/components/LeadForm").then((mod) => ({
      default: mod.ContactForm,
    })),
  { loading: () => <FormSkeleton /> }
);

export default function LeadsPage() {
  const { hasPermission } = useAuth();
  const { currency } = useCurrency();
  const { settings: contactSettings } = useContactSettings();
  const { typeFilter, setTypeFilter, newParam } = useContactsUrlState();

  // Local Filter & Pagination State
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

  // Modals & Drawers State
  const [isContactModalOpen, setIsContactModalOpen] = useState(() =>
    Boolean(newParam && (typeFilter === "lead" || typeFilter === "customer"))
  );
  const [contactModalDefaultType, setContactModalDefaultType] = useState<"lead" | "customer">(
    () => (typeFilter === "customer" ? "customer" : "lead")
  );
  const [isBulkImportModalOpen, setIsBulkImportModalOpen] = useState(false);
  const [selectedContact, setSelectedContact] = useState<ContactItem | null>(null);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(() =>
    Boolean(newParam && typeFilter === "companies")
  );
  const isCompaniesView = typeFilter === "companies";
  const canCreateLead = hasPermission(PERMISSIONS.LEADS_CREATE);
  const canCreateCustomer = hasPermission(PERMISSIONS.CUSTOMERS_CREATE);
  const newContactType = typeFilter === "customer" || (typeFilter === "ALL" && !canCreateLead)
    ? "customer"
    : "lead";
  const canCreateContact = newContactType === "customer" ? canCreateCustomer : canCreateLead;

  // Deletion State
  const [contactToDelete, setContactToDelete] = useState<ContactItem | null>(null);
  const [isDeletingContact, setIsDeletingContact] = useState(false);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  // Mutations
  const { mutateAsync: deleteLeadMutate } = useDeleteLead();
  const { mutateAsync: deleteCustomerMutate } = useDeleteCustomer();
  const { mutateAsync: bulkDeleteLeadsMutate } = useBulkDeleteLeads();

  // Contacts Data Orchestration
  const {
    combinedContacts,
    paginatedContacts,
    totalPages,
    totalCount,
    isLoading,
    isError,
    error,
    handleRetry,
  } = useContactsData({
    typeFilter,
    statusFilter,
    sourceFilter,
    search,
    sortConfig,
    currentPage,
    rowsPerPage,
  });

  const handleTypeChange = useCallback(
    (newType: string) => {
      const next = newType as ContactTypeFilter;
      setTypeFilter(next);
      if (next === "customer") {
        setSourceFilter("ALL");
      }
      setCurrentPage(1);
    },
    [setTypeFilter]
  );

  const handleSourceChange = useCallback((newSource: string) => {
    setSourceFilter(newSource);
    setCurrentPage(1);
  }, []);

  const handleStatusChange = useCallback((newStatus: string) => {
    setStatusFilter(newStatus);
    setCurrentPage(1);
  }, []);

  const handleSearchChange = useCallback((newSearch: string) => {
    setSearch(newSearch);
    setCurrentPage(1);
  }, []);

  const setSort = useCallback((key: string, dir: SortDirection) => {
    setSortConfig(dir === null ? null : { key, direction: dir });
  }, []);

  const hasActiveFilters =
    typeFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    sourceFilter !== "ALL" ||
    search.trim().length > 0;

  const handleClearFilters = useCallback(() => {
    setTypeFilter("ALL");
    setStatusFilter("ALL");
    setSourceFilter("ALL");
    setSearch("");
    setCurrentPage(1);
  }, [setTypeFilter]);

  // Row Selection Handlers
  const handleToggleSelectAll = useCallback(
    (checked: boolean) => {
      if (checked) {
        setSelectedContactIds(
          Array.from(new Set([...selectedContactIds, ...paginatedContacts.map((c) => c.id)]))
        );
      } else {
        const pageIds = new Set(paginatedContacts.map((c) => c.id));
        setSelectedContactIds(selectedContactIds.filter((id) => !pageIds.has(id)));
      }
    },
    [selectedContactIds, paginatedContacts]
  );

  const handleToggleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedContactIds((prev) =>
      checked ? [...prev, id] : prev.filter((item) => item !== id)
    );
  }, []);

  // Single Contact Delete
  const handleDeleteContact = async () => {
    if (!contactToDelete) return;
    try {
      setIsDeletingContact(true);
      if (contactToDelete.type === "Lead") {
        await deleteLeadMutate(contactToDelete.id);
      } else {
        await deleteCustomerMutate(contactToDelete.id);
      }
      toast.success(`${contactToDelete.type} "${contactToDelete.name}" deleted successfully.`);
      setSelectedContactIds((prev) => prev.filter((id) => id !== contactToDelete.id));
      setContactToDelete(null);
    } catch {
      // Error toast is handled by the delete mutation hook
    } finally {
      setIsDeletingContact(false);
    }
  };

  // Bulk Delete Contacts
  const handleBulkDelete = async () => {
    if (selectedContactIds.length === 0) return;
    try {
      setIsBulkDeleting(true);
      const selectedContacts = combinedContacts.filter((c) =>
        selectedContactIds.includes(c.id)
      );
      const leadIds = selectedContacts.filter((c) => c.type === "Lead").map((c) => c.id);
      const customerIds = selectedContacts.filter((c) => c.type === "Customer").map((c) => c.id);

      const promises: Promise<unknown>[] = [];
      if (leadIds.length > 0) {
        promises.push(bulkDeleteLeadsMutate(leadIds));
      }
      if (customerIds.length > 0) {
        customerIds.forEach((id) => promises.push(deleteCustomerMutate(id)));
      }

      await Promise.all(promises);
      toast.success(`${selectedContactIds.length} contact(s) deleted successfully.`);
      setSelectedContactIds([]);
      setBulkDeleteModalOpen(false);
    } catch {
      // Error toast is handled by the delete mutation hooks
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // CSV Export
  const exportCSV = useCallback(() => {
    if (combinedContacts.length === 0) {
      toast.error("No contacts available to export.");
      return;
    }
    const headers = [
      "ID",
      "Full Name",
      "Type",
      "Company",
      "Phone",
      "Email",
      "Source",
      "Status",
      "Service Required",
      "Estimated Budget",
      "Next Follow-up",
      "Created At",
    ];
    const rows = combinedContacts.map((c) => [
      c.id,
      `"${c.name || ""}"`,
      c.type,
      `"${c.company || ""}"`,
      c.phone || "",
      c.email || "",
      c.type === "Lead" ? `"${c.raw.source || ""}"` : "",
      c.status || c.stage || "",
      c.type === "Lead" ? `"${c.raw.serviceRequired || ""}"` : "",
      c.valueAmount || c.revenueValue || 0,
      c.type === "Lead" ? c.raw.followUpAt || "" : "",
      c.createdAt || "",
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `crm_simpluxe_leads_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Leads exported successfully.");
  }, [combinedContacts]);

  const handleEditContact = useCallback((contact: ContactItem) => {
    setSelectedContact(contact);
    setContactModalDefaultType(contact.type === "Lead" ? "lead" : "customer");
    setIsContactModalOpen(true);
  }, []);

  const handleOpenAddContact = useCallback(() => {
    setSelectedContact(null);
    setContactModalDefaultType(newContactType);
    setIsContactModalOpen(true);
  }, [newContactType]);

  if (isCompaniesView) {
    return <ContactsCompaniesPanel isAddModalOpen={isCompanyModalOpen} onAddModalOpenChange={setIsCompanyModalOpen} />;
  }

  const isEmpty = !isError && !isLoading && typeFilter !== "inactive" && combinedContacts.length === 0;
  const recordLabel = typeFilter === "lead" ? "leads" : typeFilter === "customer" ? "customers" : "leads";
  const createAction = canCreateContact
    ? { label: typeFilter === "ALL" ? "Add Lead" : newContactType === "lead" ? "Add Lead" : "Add Customer", icon: UserPlus, onClick: handleOpenAddContact }
    : undefined;
  const importAction = canCreateLead
    ? { label: "Import Data", icon: Upload, onClick: () => setIsBulkImportModalOpen(true) }
    : undefined;

  return (
    <CRMPageContainer twoStageScroll={!isEmpty} fillContent={isEmpty}>
      <CRMPageHeader
        title="Leads"
        description="Manage leads, customers, and companies in one unified view."
        icon={Users}
        secondaryActions={isEmpty || !importAction ? undefined : [{ ...importAction, label: "Bulk Upload" }]}
        primaryAction={isEmpty ? undefined : createAction}
      />

      {isEmpty ? (
        <PageEmptyState
          icon={Users}
          title={`No ${recordLabel} yet`}
          description="People you add to this view will appear here."
          primaryAction={createAction}
          secondaryAction={typeFilter === "customer" ? undefined : importAction}
        />
      ) : (
      <CRMTableCard>
        <CRMToolbar
          searchQuery={search}
          setSearchQuery={handleSearchChange}
          placeholder="Search leads..."
          selectedCount={selectedContactIds.length}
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
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              {/* Record Type Filter (All / Leads / Customers) */}
              <Select
                value={typeFilter === "inactive" ? "ALL" : typeFilter}
                onValueChange={handleTypeChange}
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
              <Select
                value={statusFilter}
                onValueChange={handleStatusChange}
              >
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
                  <Select
                    value={sourceFilter}
                    onValueChange={handleSourceChange}
                  >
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
                  onClick={exportCSV}
                  aria-label="Export"
                  title="Export"
                  className="ml-auto shrink-0 cursor-pointer sm:hidden"
                >
                  <Download className="w-4 h-4 text-muted-foreground" />
                </Button>
              </div>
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
                  <RotateCcw className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>Reset Filters</span>
                </Button>
              )}
              <Button
                variant="outline"
                onClick={exportCSV}
                className="hidden sm:inline-flex gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Export</span>
              </Button>
            </div>
          }
        />

        {/* 4. Table / Error State */}
        {isError ? (
          <PageErrorState
            title="Failed to load leads"
            message={
              error instanceof Error
                ? error.message
                : "Unable to retrieve leads. Please check your connection and retry."
            }
            onRetry={handleRetry}
            className="flex-1"
          />
        ) : (
          <ContactsDataTable
            contacts={paginatedContacts}
            selectedContactIds={selectedContactIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelect={handleToggleSelect}
            sortConfig={sortConfig}
            onSort={setSort}
            currency={currency}
            contactSettings={contactSettings}
            isLoading={isLoading}
            isError={false}
            onRetry={handleRetry}
            onEditContact={handleEditContact}
            onDeleteContact={setContactToDelete}
            onClearFilters={handleClearFilters}
            emptyPage={currentPage > 1 && totalCount > 0}
            hasActiveFilters={hasActiveFilters}
            search={search}
            recordLabel={recordLabel}
          />
        )}

        {/* 5. Pagination */}
        <CRMPagination
          loading={isLoading}
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalCount}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={(rows) => {
            setRowsPerPage(rows);
            setCurrentPage(1);
          }}
          itemName="Leads"
          pageSizeOptions={[10, 20, 50, 100]}
        />
      </CRMTableCard>
      )}

      {/* 6. Delete Dialogs */}
      <CRMDeleteDialog
        mode="single"
        isOpen={Boolean(contactToDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeletingContact) setContactToDelete(null);
        }}
        title={`Delete ${contactToDelete?.type || "Lead"}?`}
        itemName={contactToDelete?.type || "Lead"}
        description={
          <>
            Are you sure you want to delete{" "}
            <strong className="text-foreground">
              {contactToDelete?.name || "this lead"}
            </strong>
            ?
          </>
        }
        warningText="This action will permanently delete this record and its associated history."
        confirmLabel="Delete Record"
        onConfirm={handleDeleteContact}
        isDeleting={isDeletingContact}
      />

      <CRMDeleteDialog
        mode="bulk"
        isOpen={bulkDeleteModalOpen}
        onOpenChange={(open) => {
          if (!open && !isBulkDeleting) setBulkDeleteModalOpen(false);
        }}
        title="Delete Selected Leads?"
        itemName="Lead"
        selectedCount={selectedContactIds.length}
        description={
          <>
            You are about to delete{" "}
            <strong className="text-foreground">{selectedContactIds.length}</strong> selected lead records.
          </>
        }
        warningText="This action cannot be undone. All selected leads and customers will be removed."
        confirmLabel={`Delete ${selectedContactIds.length} Records`}
        onConfirm={handleBulkDelete}
        isDeleting={isBulkDeleting}
      />

      {/* 7. Unified Contact Form Modal */}
      <FormModal
        title={
          selectedContact
            ? selectedContact.type === "Lead"
              ? "Edit Lead"
              : "Edit Customer"
            : "Add Lead"
        }
        description={
          selectedContact
            ? `Update ${selectedContact.type.toLowerCase()} details.`
            : "Add a new lead or customer in one unified form."
        }
        isOpen={isContactModalOpen && (Boolean(selectedContact) || canCreateContact)}
        onOpenChange={(open) => {
          setIsContactModalOpen(open);
          if (!open) setSelectedContact(null);
        }}
        size="lg"
      >
        <ContactForm
          defaultType={contactModalDefaultType}
          initialLead={selectedContact?.type === "Lead" ? selectedContact.raw : undefined}
          initialCustomer={selectedContact?.type === "Customer" ? selectedContact.raw : undefined}
          onSuccess={() => {
            setIsContactModalOpen(false);
            setSelectedContact(null);
          }}
          onCancel={() => {
            setIsContactModalOpen(false);
            setSelectedContact(null);
          }}
        />
      </FormModal>

      {/* 9. Bulk Import Modal */}
      {isBulkImportModalOpen && importAction && (
        <BulkImportModal
          isOpen={isBulkImportModalOpen}
          onOpenChange={setIsBulkImportModalOpen}
          onSuccess={() => {
            setIsBulkImportModalOpen(false);
          }}
        />
      )}

    </CRMPageContainer>
  );
}
