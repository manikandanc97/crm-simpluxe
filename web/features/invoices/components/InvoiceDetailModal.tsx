"use client";

import React, { useState } from "react";
import { Loader2, Pencil, Printer, Trash2, X, Ban, Send, Banknote } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/ui/dialog";
import { CRMDeleteDialog } from "@/shared/components/crm/CRMDeleteDialog";
import {
  useInvoiceDetails,
  useDeleteInvoice,
  useUpdateInvoice,
  useSendInvoiceEmail,
} from "@/shared/hooks/use-invoices";
import type { InvoiceType } from "@/shared/types/invoice";
import { InvoiceDocument } from "./InvoiceDocument";
import { InvoiceDocumentSkeleton } from "./InvoiceDocumentSkeleton";
import {
  getInvoiceStatusLabel,
  getInvoiceStatusVariant,
} from "./InvoicesDataTable";

interface InvoiceDetailModalProps {
  invoiceId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (invoice: InvoiceType) => void;
  onRecordPayment?: (invoice: InvoiceType) => void;
}

export function InvoiceDetailModal({
  invoiceId,
  isOpen,
  onClose,
  onEdit,
  onRecordPayment,
}: InvoiceDetailModalProps) {
  const { hasPermission } = useAuth();
  const { data: invoiceData, isPending, isFetching, refetch } = useInvoiceDetails(invoiceId);
  const invoice: InvoiceType | undefined = invoiceData?.data;

  const { mutateAsync: deleteInvoiceMutate, isPending: isDeletingInvoice } = useDeleteInvoice();
  const { mutateAsync: updateInvoiceMutate, isPending: isUpdatingInvoice } = useUpdateInvoice();
  const { mutateAsync: sendInvoiceMutate, isPending: isSendingInvoice } = useSendInvoiceEmail();

  const [isDeleteDraftOpen, setIsDeleteDraftOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);

  if (!isOpen || !invoiceId) return null;

  const lifecycleStatus = (invoice?.lifecycleStatus || invoice?.status || "DRAFT").toUpperCase();
  const displayStatus = (invoice?.status || "DRAFT").toUpperCase();
  const isDraft = lifecycleStatus === "DRAFT";
  const isCancelledOrVoid = lifecycleStatus === "CANCELLED" || lifecycleStatus === "VOID" || lifecycleStatus === "REFUNDED";
  const isPaid = lifecycleStatus === "PAID" || invoice?.paymentStatus === "PAID";
  const hasPaymentsOrAllocations =
    Number(invoice?.paidAmount ?? 0) > 0 ||
    Number(invoice?.paymentsCount ?? 0) > 0 ||
    Number(invoice?.allocationsCount ?? 0) > 0 ||
    (invoice?.payments?.length ?? 0) > 0;

  const canUpdate = hasPermission(PERMISSIONS.INVOICES_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.INVOICES_DELETE);
  const canDeleteDraft = Boolean(invoice && canDelete && isDraft && !hasPaymentsOrAllocations);
  const canCancelInvoice = Boolean(invoice && canUpdate && !isDraft && !isCancelledOrVoid && !isPaid);
  const canEdit = Boolean(invoice && onEdit && canUpdate && isDraft && !isCancelledOrVoid && !isPaid);
  const canSendInvoice = Boolean(
    invoice && hasPermission(PERMISSIONS.INVOICES_SEND) && isDraft && !isCancelledOrVoid
  );
  const canRecordPayment = Boolean(
    invoice &&
      onRecordPayment &&
      hasPermission(PERMISSIONS.INVOICES_PAYMENT) &&
      !isDraft &&
      !isCancelledOrVoid &&
      !isPaid &&
      Number(invoice.balanceAmount ?? 0) > 0
  );

  const handlePrint = () => {
    if (!invoice?.id) return;
    window.open(`/invoices/${invoice.id}/pdf?from=invoices`, "_blank");
  };

  const handleSendInvoice = async () => {
    if (!invoice?.id) return;
    try {
      await sendInvoiceMutate({
        id: invoice.id,
        payload: {
          recipientEmail: invoice.customer?.email || undefined,
        },
      });
      refetch();
    } catch {
      // Error handled by hook toast
    }
  };

  const handleConfirmDeleteDraft = async () => {
    if (!invoice?.id) return;
    try {
      await deleteInvoiceMutate(invoice.id);
      setIsDeleteDraftOpen(false);
      onClose();
    } catch {
      // Error handled by hook toast
    }
  };

  const handleConfirmCancel = async () => {
    if (!invoice?.id) return;
    try {
      await updateInvoiceMutate({ id: invoice.id, payload: { status: "CANCELLED" } });
      setIsCancelOpen(false);
      refetch();
    } catch {
      // Error handled by hook toast
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          showCloseButton={true}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-2xl bg-card p-0 sm:max-w-3xl"
        >
          {/* Minimal header without decorative icon */}
          <DialogHeader className="shrink-0 border-b border-border bg-muted/20 px-6 py-4">
            <div className="flex flex-col gap-3 pr-8 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="font-mono text-base font-bold text-foreground">
                    {invoice?.invoiceNumber || "Invoice"}
                  </DialogTitle>
                  {invoice && (
                    <StatusBadge
                      status={getInvoiceStatusLabel(displayStatus)}
                      variant={getInvoiceStatusVariant(
                        invoice.status,
                        invoice.paymentStatus ?? undefined
                      )}
                    />
                  )}
                </div>
                <DialogDescription className="mt-0.5 truncate text-xs text-muted-foreground">
                  {invoice?.project?.name ||
                    invoice?.company?.name ||
                    invoice?.customer?.company ||
                    invoice?.customer?.name ||
                    "Invoice document"}
                </DialogDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => invoice && onEdit?.(invoice)}
                    className="h-8 gap-1.5 text-xs font-semibold"
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                )}
                {canSendInvoice && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSendInvoice}
                    disabled={isSendingInvoice}
                    className="h-8 gap-1.5 text-xs font-semibold"
                  >
                    {isSendingInvoice ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="size-3.5" aria-hidden="true" />
                    )}
                    Mark Sent
                  </Button>
                )}
                {canRecordPayment && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => invoice && onRecordPayment?.(invoice)}
                    className="h-8 gap-1.5 text-xs font-semibold"
                  >
                    <Banknote className="size-3.5" aria-hidden="true" />
                    Record Payment
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={handlePrint}
                  disabled={!invoice}
                  className="h-8 gap-1.5 text-xs font-semibold"
                >
                  <Printer className="size-3.5" aria-hidden="true" />
                  Print / PDF
                </Button>
              </div>
            </div>
          </DialogHeader>

          {/* Invoice document rendered directly without tabs */}
          <div className="flex-1 overflow-y-auto px-6 py-6">
            {isPending ? (
              <InvoiceDocumentSkeleton embedded />
            ) : !invoice ? (
              <PageErrorState
                title="Unable to load invoice details"
                onRetry={() => void refetch()}
                isRetrying={isFetching}
                className="min-h-0"
              />
            ) : (
              <InvoiceDocument invoice={invoice} embedded />
            )}
          </div>

          {/* Minimal footer — override DialogFooter negative margins so buttons are never clipped */}
          <DialogFooter className="mx-0 mb-0 shrink-0 flex-row items-center justify-between rounded-b-2xl border-t border-border bg-muted/20 px-6 py-3.5 sm:justify-between">
            <div className="flex items-center gap-2">
              {canDeleteDraft && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsDeleteDraftOpen(true)}
                  disabled={isDeletingInvoice}
                  className="h-8 gap-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  {isDeletingInvoice ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  )}
                  Delete Draft
                </Button>
              )}
              {canCancelInvoice && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsCancelOpen(true)}
                  disabled={isUpdatingInvoice}
                  className="h-8 gap-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  {isUpdatingInvoice ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Ban className="size-3.5" aria-hidden="true" />
                  )}
                  Cancel Invoice
                </Button>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              className="h-8 gap-1.5 text-xs font-semibold"
            >
              <X className="size-3.5" aria-hidden="true" />
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Draft Dialog */}
      <CRMDeleteDialog
        mode="single"
        isOpen={isDeleteDraftOpen}
        onOpenChange={setIsDeleteDraftOpen}
        title="Delete Draft Invoice"
        itemName="Draft Invoice"
        description={`Are you sure you want to delete draft invoice ${invoice?.invoiceNumber}? This action cannot be undone.`}
        confirmLabel="Delete Draft"
        onConfirm={handleConfirmDeleteDraft}
        isDeleting={isDeletingInvoice}
      />

      {/* Cancel Issued Invoice Dialog */}
      <CRMDeleteDialog
        mode="single"
        isOpen={isCancelOpen}
        onOpenChange={setIsCancelOpen}
        title="Cancel Invoice"
        itemName="Invoice"
        description={`Cancel issued invoice ${invoice?.invoiceNumber}? The record will be preserved for audit history and removed from collectible balances.`}
        confirmLabel="Cancel Invoice"
        onConfirm={handleConfirmCancel}
        isDeleting={isUpdatingInvoice}
      />
    </>
  );
}
