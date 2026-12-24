"use client";

import { Trash2, Copy, Loader2, Pencil, Eye } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { buildQuotationDuplicatePayload } from "@/features/quotations/utils/quotation-duplicate";
import { getQuotationStatusLabel, getQuotationStatusVariant } from "@/features/quotations/utils/quotation-status";
import { CRMDeleteDialog } from "@/shared/components/crm/CRMDeleteDialog";
import { FormModal } from "@/shared/components/crm/FormModal";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { useCreateQuotation, useDeleteQuotation, useQuotation, useUpdateQuotationStatus } from "@/shared/hooks/use-crm";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import type { QuotationType } from "@/shared/types/quotation";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

export default function QuotationPreview({ quotation, isOpen, onClose }: {
  quotation: QuotationType;
  isOpen: boolean;
  onClose: () => void;
}) {
  const { hasPermission } = useAuth();
  const router = useRouter();
  const { data: saved } = useQuotation(quotation.id);
  const quote = saved ?? quotation;
  const create = useCreateQuotation();
  const remove = useDeleteQuotation();
  const changeStatus = useUpdateQuotationStatus();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canEdit = hasPermission(PERMISSIONS.QUOTATIONS_UPDATE) || hasPermission(PERMISSIONS.QUOTATIONS_UPDATE_ASSIGNED);
  const statuses = [
    ["DRAFT", "Draft"], ["SENT", "Sent"], ["REJECTED", "Rejected"], ["EXPIRED", "Expired"],
    ...(hasPermission(PERMISSIONS.QUOTATIONS_APPROVE) ? [["APPROVED", "Accepted"]] : []),
  ];
  const status = quote.status === "ACCEPTED" ? "APPROVED" : quote.status;

  return (
    <>
      <FormModal isOpen={isOpen && !confirmDelete} onOpenChange={(open) => { if (!open) onClose(); }}
        title={quote.projectTitle || quote.dealName || quote.quoteId || "Quotation"}
        description={quote.quoteId} size="lg">
        <div className="space-y-6">
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-muted-foreground">Customer / company</dt><dd>{quote.client}</dd></div>
            <div><dt className="text-muted-foreground">Total amount</dt><dd className="font-semibold tabular-nums">{quote.amount}</dd></div>
            <div><dt className="text-muted-foreground">Quotation date</dt><dd>{quote.quotationDate}</dd></div>
            <div><dt className="text-muted-foreground">Status</dt><dd><StatusBadge status={getQuotationStatusLabel(quote.status)} variant={getQuotationStatusVariant(quote.status)} /></dd></div>
            {quote.customerPhone && (
              <div><dt className="text-muted-foreground">Phone number (internal)</dt><dd className="tabular-nums">{quote.customerPhone}</dd></div>
            )}
            {quote.industry && (
              <div><dt className="text-muted-foreground">Industry (internal)</dt><dd>{quote.industry}</dd></div>
            )}
          </dl>
          {canEdit && (
            <Select value={status} disabled={changeStatus.isPending} onValueChange={(next) => changeStatus.mutate({ id: quote.id, status: next })}>
              <SelectTrigger aria-label="Change quotation status"><SelectValue placeholder="Change status" /></SelectTrigger>
              <SelectContent>{statuses.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <div className="flex flex-wrap gap-2">
            {hasPermission(PERMISSIONS.QUOTATIONS_DELETE) && <Button variant="ghost" onClick={() => setConfirmDelete(true)}><Trash2 aria-hidden="true" />Delete</Button>}
            {hasPermission(PERMISSIONS.QUOTATIONS_CREATE) && (
              <Button variant="outline" disabled={create.isPending} onClick={() => {
                create.mutate(buildQuotationDuplicatePayload(quote), {
                  onSuccess: (created) => { onClose(); router.push(`/quotations/${created.id}/edit`); },
                });
              }}>{create.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Copy aria-hidden="true" />}{create.isPending ? "Duplicating…" : "Duplicate"}</Button>
            )}
            {canEdit && <Button asChild variant="outline"><Link href={`/quotations/${quote.id}/edit`}><Pencil aria-hidden="true" />Edit</Link></Button>}
            <Button asChild><Link href={`/quotations/${quote.id}/pdf`}><Eye aria-hidden="true" />Preview quotation</Link></Button>
          </div>
        </div>
      </FormModal>
      <CRMDeleteDialog mode="single" isOpen={confirmDelete} onOpenChange={setConfirmDelete}
        title="Delete quotation?" itemName="Quotation"
        description={`Delete quotation ${quote.quoteId}?`}
        onConfirm={() => remove.mutate(quote.id, { onSuccess: onClose })} isDeleting={remove.isPending} />
    </>
  );
}
