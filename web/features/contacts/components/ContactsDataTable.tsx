"use client";

import React, { useMemo } from "react";
import { Mail, Phone, Edit, Trash2, Users } from "lucide-react";
import { CRMDataTable, CRMDataTableColumn } from "@/shared/components/crm/CRMDataTable";
import { CRMActionMenu, CRMActionMenuItemConfig } from "@/shared/components/crm/CRMActionMenu";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { formatCurrency, formatDate } from "@/shared/utils/formatters";
import { getOrgAvatarColor } from "@/shared/utils/avatar-colors";
import { cn } from "@/shared/lib/utils";
import type { ContactItem } from "../hooks/use-contacts-data";
import type { SortDirection } from "@/shared/components/DataTableColumnHeader";
import type { ContactSettingsConfig } from "../hooks/use-contact-settings";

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
  onAddContact: () => void;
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
}: ContactsDataTableProps) {
  const selectedIdSet = useMemo(() => new Set(selectedContactIds), [selectedContactIds]);
  const isAllSelected =
    contacts.length > 0 && contacts.every((c) => selectedIdSet.has(c.id));

  const columns = useMemo<CRMDataTableColumn<ContactItem>[]>(() => {
    return [
      // 1. Row Selection
      {
        header: (
          <div className="flex items-center justify-center">
            <Checkbox
              checked={isAllSelected}
              onCheckedChange={(checked) => onToggleSelectAll(Boolean(checked))}
              aria-label="Select all contacts on this page"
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
                aria-label={`Select contact ${contact.name || "unnamed"}`}
              />
            </div>
          );
        },
        className: "w-12 px-3 text-center",
        headerClassName: "w-12 px-3 text-center",
        align: "center",
      },

      // 2. Contact Name & Company
      {
        header: "Contact",
        sortable: true,
        sortDirection: sortConfig?.key === "name" ? sortConfig.direction : null,
        onSort: (dir) => onSort("name", dir),
        cell: (contact) => {
          const color = getOrgAvatarColor(contact.name || "Contact");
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
                {contact.name ? contact.name.charAt(0).toUpperCase() : "C"}
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onEditContact(contact)}
                  className="font-bold text-sm text-foreground hover:text-primary transition-colors cursor-pointer truncate block text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xs"
                  title={contact.name || "Unnamed Contact"}
                >
                  {contact.name || "Unnamed Contact"}
                </button>
                <p className="text-xs text-muted-foreground truncate" title={contact.company || ""}>
                  {contact.company || "No Company"}
                </p>
              </div>
            </div>
          );
        },
        className: "min-w-[200px] max-w-[280px]",
      },

      // 3. Type Badge
      {
        header: "Type",
        sortable: true,
        sortDirection: sortConfig?.key === "type" ? sortConfig.direction : null,
        onSort: (dir) => onSort("type", dir),
        cell: (contact) => (
          <Badge
            variant={contact.type === "Customer" ? "info" : "secondary"}
            className="font-bold text-[10px] tracking-wider"
          >
            {contact.type}
          </Badge>
        ),
        className: "w-28",
      },

      // 4. Status
      {
        header: "Status",
        cell: (contact) => {
          // Status badge mapping — use raw DB value for color variant
          let statusVariant: "slate" | "emerald" | "indigo" | "neutral" | "rose" | "amber" | "blue" = "slate";
          if (contact.type === "Customer") {
            statusVariant =
              contact.status === "ACTIVE"
                ? "emerald"
                : contact.status === "PREMIUM"
                ? "indigo"
                : "neutral";
          } else {
            const rawStage = (contact.status || contact.stage || "").toUpperCase();
            if (rawStage === "WON") statusVariant = "emerald";
            else if (rawStage === "LOST") statusVariant = "rose";
            else if (rawStage === "PROPOSAL_SENT") statusVariant = "indigo";
            else if (rawStage === "CONTACTED") statusVariant = "amber";
            else statusVariant = "blue";
          }

          // Map the raw DB stage to the pipeline display label
          const STAGE_DISPLAY_MAP: Record<string, string> = {
            NEW: "New Lead",
            CONTACTED: "Negotiation",
            PROPOSAL_SENT: "Proposal",
            WON: "Won",
            LOST: "Lost",
            // Customer statuses
            ACTIVE: "Active",
            PREMIUM: "Premium",
            INACTIVE: "Inactive",
          };

          const rawStageKey = (contact.status || contact.stage || "NEW").toUpperCase();
          const resolvedStatus =
            contact.type === "Customer"
              ? (STAGE_DISPLAY_MAP[contact.status?.toUpperCase() || "ACTIVE"] || contact.status || "Active")
              : (STAGE_DISPLAY_MAP[rawStageKey] || rawStageKey);

          return <StatusBadge status={resolvedStatus} variant={statusVariant} />;
        },
        className: "w-32",
      },

      // 5. Contact Info
      {
        header: "Contact Info",
        cell: (contact) => (
          <div className="flex flex-col gap-1 min-w-0">
            {contact.email ? (
              <span className="flex items-center gap-1.5 font-medium text-foreground truncate">
                <Mail className="w-3 h-3 text-muted-foreground shrink-0" />
                <span className="truncate">{contact.email}</span>
              </span>
            ) : (
              <span className="text-muted-foreground text-[11px]">—</span>
            )}
            {contactSettings.showPhone !== false && contact.phone && (
              <span className="flex items-center gap-1.5 font-medium text-muted-foreground truncate">
                <Phone className="w-3 h-3 text-muted-foreground shrink-0" />
                <span className="truncate">{contact.phone}</span>
              </span>
            )}
          </div>
        ),
        className: "min-w-[180px]",
      },

      // 6. Revenue
      {
        header: "Revenue",
        sortable: true,
        sortDirection: sortConfig?.key === "revenue" ? sortConfig.direction : null,
        onSort: (dir) => onSort("revenue", dir),
        cell: (contact) => {
          const revenueVal = contact.valueAmount ?? contact.revenueValue ?? 0;
          return (
            <span className="font-bold text-foreground">
              {revenueVal > 0 ? formatCurrency(revenueVal, currency) : "—"}
            </span>
          );
        },
        className: "w-32",
      },

      // 7. Created Date
      {
        header: "Created Date",
        sortable: true,
        sortDirection: sortConfig?.key === "date" ? sortConfig.direction : null,
        onSort: (dir) => onSort("date", dir),
        cell: (contact) => {
          const rawDate = (contact.createdAt as string) || (contact.lastContact as string);
          return (
            <div>
              <p className="text-xs font-semibold text-foreground">
                {formatDate(rawDate, "—")}
              </p>
            </div>
          );
        },
        className: "w-36",
      },

      // 8. Actions
      {
        header: <span className="sr-only">Actions</span>,
        cell: (contact) => {
          const actionItems: CRMActionMenuItemConfig[] = [
            {
              label: `Edit ${contact.type}`,
              icon: Edit,
              onClick: () => onEditContact(contact),
            },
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
              aria-label={`Actions for ${contact.name || "contact"}`}
              triggerTooltip="Contact actions"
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
  ]);

  return (
    <CRMDataTable<ContactItem>
      data={contacts}
      columns={columns}
      isLoading={isLoading}
      isError={isError}
      error={error}
      onRetry={onRetry}
      emptyIcon={Users}
      emptyTitle="No contacts found"
      emptyDescription={
        hasActiveFilters
          ? "No contacts match your current search or filter criteria."
          : "Get started by adding your first lead or customer."
      }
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
