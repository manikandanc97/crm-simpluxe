"use client";

import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { useAuth } from "@/features/auth/components/auth-provider";
import React, { useState } from "react";
import { Eye, Plus } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState } from "@/shared/components/EmptyState";
import { CreateInvoiceModal } from "@/features/invoices/components/CreateInvoiceModal";
import { InvoiceDetailModal } from "@/features/invoices/components/InvoiceDetailModal";
import { useInvoices } from "@/shared/hooks/use-invoices";
import { useCurrency } from "@/shared/hooks/use-currency";
import type { InvoiceType } from "@/shared/types/invoice";
import type { ProjectRecord } from "@/shared/types/project";
import { formatShortDate } from "../utils/project-display";

interface ProjectInvoicesTabProps {
  project: ProjectRecord;
  enabled: boolean;
}

export function ProjectInvoicesTab({
  project,
  enabled,
}: ProjectInvoicesTabProps) {
  const { formatCurrency } = useCurrency();
  const isClosed = project.status === "CLOSED";
  const { hasPermission } = useAuth();
  const canCreate = !isClosed && hasPermission(PERMISSIONS.INVOICES_CREATE);

  const [createOpen, setCreateOpen] = useState(false);
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);

  const { data, isPending, isError, refetch } = useInvoices(
    { projectId: project.id, limit: 50 },
    { enabled }
  );

  const invoices = (data?.invoices ?? []) as InvoiceType[];

  if (isError && !data) {
    return <PageErrorState title="Could not load project invoices" onRetry={() => void refetch()} className="min-h-0 p-2" />;
  }

  if (isPending) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Invoices</h3>
          <p className="text-xs text-muted-foreground">
            {isClosed
              ? "This project is closed. Financial records are read-only until reopened."
              : "Review project invoices and their current settlement balances."}
          </p>
        </div>
        {canCreate && invoices.length > 0 && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4 mr-1.5" />
            Create Invoice
          </Button>
        )}
      </div>

      {invoices.length === 0 ? (
        <EmptyState
          size="sm"
          title="No invoices for this project"
          description="Generate an invoice linked to this project to begin tracking billing and payments."
          primaryAction={
            canCreate
              ? { label: "Create invoice", icon: Plus, onClick: () => setCreateOpen(true) }
              : undefined
          }
        />
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Invoice #</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((inv) => {
                const currency = inv.currency || project.currency || "INR";
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-semibold text-sm">
                      {inv.invoiceNumber || inv.id.slice(0, 8)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {inv.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                      {formatShortDate(inv.dueDate)}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium tabular-nums whitespace-nowrap">
                      {formatCurrency(inv.totalAmount ?? 0, currency)}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatCurrency(inv.paidAmount ?? 0, currency)}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium tabular-nums whitespace-nowrap">
                      {formatCurrency(inv.balanceAmount ?? 0, currency)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailInvoiceId(inv.id)}
                        >
                          <Eye className="size-3.5 mr-1" />
                          View
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <CreateInvoiceModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        initialCustomerId={project.customerId || undefined}
        initialCompanyId={project.companyId || undefined}
        initialDealId={project.dealId}
        initialProjectId={project.id}
      />

      <InvoiceDetailModal
        isOpen={Boolean(detailInvoiceId)}
        onClose={() => setDetailInvoiceId(null)}
        invoiceId={detailInvoiceId}
      />
    </div>
  );
}
