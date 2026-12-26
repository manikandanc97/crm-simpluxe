"use client";

import React, { useMemo } from "react";
import { Mail, Phone, Pencil, Trash2, Users, FileText } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { CRMDataTable, CRMDataTableColumn } from "@/shared/components/crm/CRMDataTable";
import { CRMActionMenu, CRMActionMenuItemConfig } from "@/shared/components/crm/CRMActionMenu";
import { StatusBadge, type StatusVariant } from "@/shared/components/StatusBadge";
import { LeadSourceBadge } from "@/shared/components/LeadSourceBadge";
import { Checkbox } from "@/shared/ui/checkbox";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import { capitalizeWords, formatDate } from "@/shared/utils/formatters";
import { getOrgAvatarColor } from "@/shared/utils/avatar-colors";
import { cn } from "@/shared/lib/utils";
import type { ContactItem } from "../hooks/use-leads-data";
import type { SortDirection } from "@/shared/components/DataTableColumnHeader";
import type { ContactSettingsConfig } from "../hooks/use-lead-settings";

interface ContactsDataTableProps {
  contacts: ContactItem[];
  selectedContactIds: string[];
  onToggleSelectAll: (checked: boolean) => void;
  onToggleSelect: (id: string, checked: boolean) => void;
  sortConfig: { key: string; direction: "asc" | "desc" } | null;
  onSort: (key: string, direction: SortDirection) => void;
  currency: string;
  contactSettings: ContactSettingsConfig;
  isLoading: boolean;
  isError: boolean;
  error?: Error | string | null;
  onRetry?: () => void;
  onEditContact: (contact: ContactItem) => void;
  onDeleteContact: (contact: ContactItem) => void;
  onClearFilters: () => void;
  hasActiveFilters: boolean;
  emptyPage: boolean;
  search: string;
  recordLabel: "contacts" | "leads" | "customers";
}

function ContactsDataTableInner({
  contacts,
  selectedContactIds,
  onToggleSelectAll,
  onToggleSelect,
  sortConfig,
  onSort,
  currency,
  contactSettings,
  isLoading,
  isError,
  error,
  onRetry,
  onEditContact,
  onDeleteContact,
  hasActiveFilters,
  emptyPage,
  search,
  onClearFilters,
  recordLabel,
}: ContactsDataTableProps) {
  const { hasPermission } = useAuth();
  const canCreateQuotation = hasPermission(PERMISSIONS.QUOTATIONS_CREATE);
  const selectedIdSet = useMemo(() => new Set(selectedContactIds), [selectedContactIds]);
  const isAllSelected =
    contacts.length > 0 && contacts.every((c) => selectedIdSet.has(c.id));

  const columns = useMemo<CRMDataTableColumn<ContactItem>[]>(() => {
    return [
      // 1. Row Selection
      {
        loadingVariant: "checkbox",
        header: (
          <div className="flex items-center justify-center">
            <Checkbox
              checked={isAllSelected}
              onCheckedChange={(checked) => onToggleSelectAll(Boolean(checked))}
              aria-label="Select all leads on this page"
            />
          </div>
        ),
        cell: (contact) => {
          const isSelected = selectedIdSet.has(contact.id);
          return (
            <div
              className="flex items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <Checkbox
                checked={isSelected}
                onCheckedChange={(checked) => onToggleSelect(contact.id, Boolean(checked))}
                aria-label={`Select lead ${contact.name || "unnamed"}`}
              />
            </div>
          );
        },
        className: "w-12 px-3 text-center",
        headerClassName: "w-12 px-3 text-center",
        align: "center",
      },

      // 2. Contact Person, Company & Service
      {
        loadingVariant: "avatar",
        header: "Leads",
        sortable: true,
        sortDirection: sortConfig?.key === "name" ? sortConfig.direction : null,
        onSort: (dir) => onSort("name", dir),
        cell: (contact) => {
          const companyName = capitalizeWords(contact.company);
          const personName = capitalizeWords(contact.name);
          const primaryLabel = personName || companyName || "Unnamed Lead";
          const secondaryParts: string[] = [];
          if (companyName && companyName !== primaryLabel) secondaryParts.push(companyName);
          if (contact.type === "Lead" && contact.raw.serviceRequired) {
            secondaryParts.push(capitalizeWords(contact.raw.serviceRequired));
          }
          const secondaryLabel = secondaryParts.join(" · ");
          const color = getOrgAvatarColor(primaryLabel);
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
                {primaryLabel.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onEditContact(contact)}
                  className="font-bold text-sm text-foreground hover:text-primary transition-colors cursor-pointer truncate block text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xs"
                  title={primaryLabel}
                >
                  {primaryLabel}
                </button>
                {secondaryLabel && (
                  <p className="text-xs text-muted-foreground truncate" title={secondaryLabel}>
                    {secondaryLabel}
                  </p>
                )}
              </div>
            </div>
          );
        },
        className: "min-w-[200px] max-w-[280px]",
      },

      // 3. Status (Classic Full CRM lifecycle for Leads)
      {
        header: "Status",
        cell: (contact) => {
          let statusVariant: StatusVariant = "neutral";
          let resolvedStatus = "";

          if (contact.type === "Customer") {
            const customerStatus = (contact.status || "ACTIVE").toUpperCase();
            if (customerStatus === "ACTIVE") {
              statusVariant = "success";
              resolvedStatus = "Active";
            } else if (customerStatus === "PREMIUM") {
              statusVariant = "info";
              resolvedStatus = "Premium";
            } else if (customerStatus === "INACTIVE") {
              statusVariant = "neutral";
              resolvedStatus = "Inactive";
            } else {
              resolvedStatus = contact.status || "Active";
            }
          } else {
            const rawStage = String(contact.stage || contact.status || "NEW")
              .trim()
              .toUpperCase()
              .replace(/\s+/g, "_");

            if (rawStage === "WON") {
              statusVariant = "success";
              resolvedStatus = "Won";
            } else if (rawStage === "LOST") {
              statusVariant = "destructive";
              resolvedStatus = "Lost";
            } else if (rawStage === "PROPOSAL_SENT" || rawStage === "PROPOSAL") {
              statusVariant = "info";
              resolvedStatus = "Proposal Sent";
            } else if (rawStage === "CONTACTED" || rawStage === "NEGOTIATION") {
              statusVariant = "warning";
              resolvedStatus = "Contacted";
            } else {
              statusVariant = "neutral";
              resolvedStatus = "New";
            }
          }

          return <StatusBadge status={resolvedStatus} variant={statusVariant} />;
        },
        className: "w-36",
      },

      // 4. Contact Info (Phone only)
      {
        header: "Phone",
        cell: (contact) => {
          const hasPhone = contactSettings.showPhone !== false && Boolean(contact.phone);
          if (!hasPhone) {
            return <span className="text-muted-foreground text-xs">—</span>;
          }
          return (
            <span className="flex items-center gap-1.5 font-medium text-foreground truncate">
              <Phone className="w-3 h-3 text-muted-foreground shrink-0" />
              <span className="truncate">{contact.phone}</span>
            </span>
          );
        },
        className: "min-w-[150px]",
      },

      // 5. Budget / Revenue
      {
        header: "Budget",
        sortable: true,
        sortDirection: sortConfig?.key === "revenue" ? sortConfig.direction : null,
        onSort: (dir) => onSort("revenue", dir),
        cell: (contact) => {
          const revenueVal = contact.valueAmount ?? contact.revenueValue ?? 0;
          return revenueVal > 0 ? (
            <CurrencyValue
              value={revenueVal}
              currency={currency}
              className="font-bold text-foreground"
            />
          ) : (
            <span className="font-medium text-muted-foreground">—</span>
          );
        },
        className: "w-32",
      },

      // 6. Source
      {
        header: "Source",
        sortable: true,
        sortDirection: sortConfig?.key === "source" ? sortConfig.direction : null,
        onSort: (dir) => onSort("source", dir),
        cell: (contact) => {
          const source = contact.type === "Lead" ? contact.raw.source?.trim() : "";
          return <LeadSourceBadge source={source} className="whitespace-nowrap" />;
        },
        className: "w-32",
      },

      // 7. Next Follow-up
      {
        header: "Follow-up",
        sortable: true,
        sortDirection: sortConfig?.key === "followUpAt" ? sortConfig.direction : null,
        onSort: (dir) => onSort("followUpAt", dir),
        cell: (contact) => {
          if (contact.type !== "Lead" || !contact.raw.followUpAt) {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          return (
            <p className="text-xs font-semibold text-foreground">
              {formatDate(contact.raw.followUpAt, "—")}
            </p>
          );
        },
        className: "w-32",
      },

      // 8. Actions
      {
        header: <span className="sr-only">Actions</span>,
        cell: (contact) => {
          const actionItems: CRMActionMenuItemConfig[] = [
            {
              label: `Edit ${contact.type}`,
              icon: Pencil,
              onClick: () => onEditContact(contact),
            },
            ...(contact.type === "Lead" && canCreateQuotation
              ? [
                  {
                    label: "Create quotation",
                    icon: FileText,
                    href: `/quotations/new?leadId=${encodeURIComponent(contact.id)}`,
                  },
                ]
              : []),
            ...(contact.email
              ? [
                  {
                    label: "Send Email",
                    icon: Mail,
                    onClick: () => window.open(`mailto:${contact.email}`),
                  },
                ]
              : []),
            {
              label: `Delete ${contact.type}`,
              icon: Trash2,
              variant: "destructive" as const,
              separatorBefore: true,
              onClick: () => onDeleteContact(contact),
            },
          ];

          return (
            <CRMActionMenu
              items={actionItems}
              aria-label={`Actions for ${contact.name || "lead"}`}
              triggerTooltip="Lead actions"
            />
          );
        },
        className: "w-16 text-right",
        headerClassName: "w-16 text-right",
        align: "right",
      },
    ];
  }, [
    isAllSelected,
    selectedIdSet,
    onToggleSelectAll,
    onToggleSelect,
    sortConfig,
    onSort,
    currency,
    contactSettings,
    onEditContact,
    onDeleteContact,
    canCreateQuotation,
  ]);

  return (
    <CRMDataTable<ContactItem>
      data={contacts}
      columns={columns}
      isLoading={isLoading}
      isError={isError}
      error={error}
      onRetry={onRetry}
      emptyPage={emptyPage}
      emptyIcon={Users}
      emptyTitle={`No ${recordLabel} yet`}
      emptyCriteria={search.trim() ? "search" : hasActiveFilters ? "filter" : undefined}
      onResetEmptyCriteria={onClearFilters}
      hasPagination={false}
      rowClassName={(contact) =>
        cn(
          "transition-colors",
          selectedIdSet.has(contact.id) && "bg-primary/[0.04]"
        )
      }
    />
  );
}

export const ContactsDataTable = React.memo(ContactsDataTableInner);
ContactsDataTable.displayName = "ContactsDataTable";
