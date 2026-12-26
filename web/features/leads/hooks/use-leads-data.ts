"use client";

import { useMemo } from "react";
import { useLeads } from "@/shared/hooks/use-crm";
import { useAuth } from "@/features/auth/components/auth-provider";
import type { ContactTypeFilter } from "./use-leads-url-state";
import type { LeadType } from "@/shared/types/lead";

export type ContactItem = {
  id: string;
  type: "Lead";
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  stage?: string;
  status?: string;
  valueAmount?: number;
  revenueValue?: number;
  createdAt?: string;
  lastContact?: string;
  raw: LeadType;
  [key: string]: unknown;
};

export interface UseContactsDataProps {
  typeFilter: ContactTypeFilter;
  statusFilter: string;
  sourceFilter?: string;
  search: string;
  sortConfig: { key: string; direction: "asc" | "desc" } | null;
  currentPage: number;
  rowsPerPage: number;
}

export function useContactsData({
  typeFilter,
  statusFilter,
  sourceFilter = "ALL",
  search,
  sortConfig,
  currentPage,
  rowsPerPage,
}: UseContactsDataProps) {
  const { isHydrated, isAuthenticated, isInitializing } = useAuth();

  const {
    data: leadsData,
    isLoading: leadsLoading,
    isPending: leadsPending,
    isError: isLeadsError,
    error: leadsError,
    refetch: refetchLeads,
  } = useLeads({ limit: 100 });

  const safeLeads = useMemo(
    () => (Array.isArray(leadsData?.leads) ? leadsData.leads : []),
    [leadsData]
  );

  // Map Leads into strongly typed ContactItems (Won deals/leads represent customers)
  const combinedContacts = useMemo<ContactItem[]>(() => {
    const mappedLeads: ContactItem[] = safeLeads.map((lead: LeadType) => ({
      ...lead,
      type: "Lead" as const,
      raw: lead,
    }));

    return mappedLeads.sort(
      (a, b) =>
        new Date((b.createdAt as string) || (b.lastContact as string) || 0).getTime() -
        new Date((a.createdAt as string) || (a.lastContact as string) || 0).getTime()
    );
  }, [safeLeads]);

  // Derived Metrics
  const metrics = useMemo(() => {
    const totalContacts = safeLeads.length;
    const activeLeads = safeLeads.filter((l: LeadType) => {
      const stage = (l.stage || l.status || "").toUpperCase();
      return stage !== "LOST";
    }).length;
    const customersCount = safeLeads.filter((l: LeadType) => {
      const stage = (l.stage || l.status || "").toUpperCase();
      return stage === "WON";
    }).length;
    const pipelineRevenue = safeLeads.reduce((acc: number, l: LeadType) => {
      const val = l.valueAmount ?? 0;
      return acc + (typeof val === "number" && !isNaN(val) ? val : 0);
    }, 0);

    return {
      totalContacts,
      activeLeads,
      customersCount,
      pipelineRevenue,
    };
  }, [safeLeads]);

  // Filtered leads
  const filteredContacts = useMemo(() => {
    const filtered = combinedContacts.filter((contact) => {
      // 1. Legacy type query support
      if (typeFilter === "inactive") {
        const isInactive = contact.stage === "LOST" || contact.status === "LOST";
        if (!isInactive) return false;
      }

      // 2. Status Filter
      if (statusFilter !== "ALL") {
        const filterKey = statusFilter.toLowerCase();
        const rawStage = String(contact.stage || contact.status || "")
          .trim()
          .toUpperCase()
          .replace(/\s+/g, "_");
        const normalizedStage =
          rawStage === "WON"
            ? "won"
            : rawStage === "LOST"
              ? "lost"
              : rawStage === "PROPOSAL_SENT" || rawStage === "PROPOSAL"
                ? "proposal_sent"
                : rawStage === "CONTACTED" || rawStage === "NEGOTIATION"
                  ? "contacted"
                  : "new";
        if (filterKey === "active") {
          if (normalizedStage === "lost") return false;
        } else if (filterKey === "proposal") {
          if (normalizedStage !== "proposal_sent") return false;
        } else if (filterKey === "negotiation") {
          if (normalizedStage !== "contacted") return false;
        } else if (normalizedStage !== filterKey) {
          return false;
        }
      }

      // 3. Source Filter
      if (sourceFilter !== "ALL") {
        const leadSource = (contact.raw.source || "").trim().toLowerCase();
        if (leadSource !== sourceFilter.trim().toLowerCase()) return false;
      }

      // 4. Search Filter (name, company, email, phone, source, serviceRequired)
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        (contact.name && contact.name.toLowerCase().includes(q)) ||
        (contact.company && contact.company.toLowerCase().includes(q)) ||
        (contact.email && contact.email.toLowerCase().includes(q)) ||
        (contact.phone && contact.phone.toLowerCase().includes(q)) ||
        (contact.raw.source && contact.raw.source.toLowerCase().includes(q)) ||
        (contact.raw.serviceRequired &&
          contact.raw.serviceRequired.toLowerCase().includes(q))
      );
    });

    // 5. Sorting
    if (!sortConfig) return filtered;
    return [...filtered].sort((a, b) => {
      let aVal: unknown = a[sortConfig.key];
      let bVal: unknown = b[sortConfig.key];

      if (sortConfig.key === "revenue") {
        aVal = a.valueAmount ?? a.revenueValue ?? 0;
        bVal = b.valueAmount ?? b.revenueValue ?? 0;
      } else if (sortConfig.key === "date") {
        aVal = new Date((a.createdAt as string) || (a.lastContact as string) || 0).getTime();
        bVal = new Date((b.createdAt as string) || (b.lastContact as string) || 0).getTime();
      } else if (sortConfig.key === "followUpAt") {
        aVal = a.raw.followUpAt ? new Date(a.raw.followUpAt).getTime() : 0;
        bVal = b.raw.followUpAt ? new Date(b.raw.followUpAt).getTime() : 0;
      } else if (sortConfig.key === "source") {
        aVal = a.raw.source || "";
        bVal = b.raw.source || "";
      } else {
        aVal = aVal ?? "";
        bVal = bVal ?? "";
      }

      if (typeof aVal === "number" && typeof bVal === "number") {
        return sortConfig.direction === "asc" ? aVal - bVal : bVal - aVal;
      }

      const strA = String(aVal).toLowerCase();
      const strB = String(bVal).toLowerCase();
      if (strA < strB) return sortConfig.direction === "asc" ? -1 : 1;
      if (strA > strB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [combinedContacts, search, typeFilter, statusFilter, sourceFilter, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / rowsPerPage));
  const paginatedContacts = useMemo(() => {
    return filteredContacts.slice(
      (currentPage - 1) * rowsPerPage,
      currentPage * rowsPerPage
    );
  }, [filteredContacts, currentPage, rowsPerPage]);

  const isLoading =
    !isHydrated ||
    !isAuthenticated ||
    isInitializing ||
    ((leadsLoading || leadsPending) && !leadsData);

  const isError = isLeadsError && !leadsData;
  const error = leadsError;

  const handleRetry = () => {
    refetchLeads();
  };

  return {
    combinedContacts,
    filteredContacts,
    paginatedContacts,
    metrics,
    totalPages,
    totalCount: filteredContacts.length,
    isLoading,
    isError,
    error,
    handleRetry,
  };
}
