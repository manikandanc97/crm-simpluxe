"use client";

import { EmptyState } from "@/shared/components/EmptyState";
import { FormModal } from "@/shared/components/crm/FormModal";
import type React from "react";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CircleDollarSign, FileText, Loader2, Pencil, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import client from "@/shared/lib/api/client";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { useInvoices } from "@/shared/hooks/use-invoices";

const InvoiceDetailModal = dynamic(
  () =>
    import("@/features/invoices/components/InvoiceDetailModal").then((m) => ({
      default: m.InvoiceDetailModal,
    })),
  { ssr: false }
);
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { DateInput } from "@/shared/ui/date-picker";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Skeleton } from "@/shared/ui/skeleton";
import { useCurrency } from "@/shared/hooks/use-currency";
import { getApiErrorMessage } from "@/shared/lib/api/error";
import {
  useCreateProjectPayment,
  useProjectPayments,
  useReverseProjectReceipt,
  useUpdateProjectPayment,
} from "@/shared/hooks/use-projects";
import type { ProjectReceipt, ProjectRecord } from "@/shared/types/project";
import { formatShortDate } from "../utils/project-display";

const receiptSchema = z.object({
  amount: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount with up to two decimals.")
    .refine((value) => Number(value) > 0, "Amount must be greater than zero."),
  paymentType: z.enum(["ADVANCE", "PARTIAL", "MILESTONE", "FINAL", "OTHER"]),
  paymentDate: z.iso.date({ error: "Enter a valid received date." }),
});
type ReceiptValues = z.infer<typeof receiptSchema>;

function dateInputValue(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function money(
  value: string | number,
  currency: string,
  formatCurrency: (amount: number, currency?: string) => string
) {
  return formatCurrency(Number(value) || 0, currency);
}

export function ProjectPaymentsTab({
  project,
  enabled,
  canManage,
  openRecordPayment = false,
  onRecordPaymentOpenChange,
}: {
  project: ProjectRecord;
  enabled: boolean;
  canManage: boolean;
  openRecordPayment?: boolean;
  onRecordPaymentOpenChange?: (open: boolean) => void;
}) {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const { formatCurrency } = useCurrency();
  const [reversalPayment, setReversalPayment] = useState("");
  const [reversalReason, setReversalReason] = useState("");
  const [mutationError, setMutationError] = useState("");
  const [receiptError, setReceiptError] = useState("");
  const [editingPayment, setEditingPayment] = useState<ProjectReceipt | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [isOpeningInvoice, setIsOpeningInvoice] = useState(false);

  const { data: invoicesData } = useInvoices(
    { projectId: project.id, limit: 10 },
    { enabled }
  );
  const activeInvoice = (invoicesData?.invoices ?? []).find(
    (inv) => !["CANCELLED", "VOID", "REFUNDED"].includes(String(inv.status || "").toUpperCase())
  );
  const canCreateInvoice = hasPermission(PERMISSIONS.INVOICES_CREATE);

  async function handleOpenInvoice() {
    if (activeInvoice) {
      setPreviewInvoiceId(activeInvoice.id);
      return;
    }
    if (!canCreateInvoice) return;
    try {
      setIsOpeningInvoice(true);
      const res = await client.post<{
        success: boolean;
        data: { invoiceId: string; invoiceNumber?: string; created: boolean };
      }>(`/crm/projects/${project.id}/invoice`);
      const invoiceId = res.data?.data?.invoiceId;
      if (invoiceId) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["crm-invoices"] }),
          queryClient.invalidateQueries({ queryKey: ["crm-invoice-detail", invoiceId] }),
          queryClient.invalidateQueries({ queryKey: ["projects"] }),
        ]);
        if (res.data.data.created) {
          toast.success(`Invoice ${res.data.data.invoiceNumber ?? ""} generated`);
        }
        setPreviewInvoiceId(invoiceId);
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to generate invoice."));
    } finally {
      setIsOpeningInvoice(false);
    }
  }

  const {
    data: paymentData,
    isPending: paymentsLoading,
    isFetching: paymentsFetching,
    refetch: refetchPayments,
  } = useProjectPayments(project.id, enabled);

  const payments = paymentData ?? [];
  const isClosed = project.status === "CLOSED";
  const createPayment = useCreateProjectPayment(project.id);
  const updatePayment = useUpdateProjectPayment(project.id);
  const reverse = useReverseProjectReceipt(project.id);
  const isSavingReceipt = createPayment.isPending || updatePayment.isPending;
  const amountLocked = Boolean(editingPayment?.allocations?.length);

  const receiptForm = useForm<ReceiptValues>({
    resolver: zodResolver(receiptSchema),
    defaultValues: { amount: "", paymentType: "ADVANCE", paymentDate: dateInputValue() },
  });
  const selectedPaymentType = useWatch({ control: receiptForm.control, name: "paymentType" });

  function startEditing(payment: ProjectReceipt) {
    setReceiptError("");
    receiptForm.reset({
      amount: payment.amount,
      paymentType: payment.paymentType ?? "OTHER",
      paymentDate: dateInputValue(new Date(payment.paymentDate)),
    });
    setEditingPayment(payment);
  }

  function closeReceipt() {
    setReceiptError("");
    if (editingPayment) {
      setEditingPayment(null);
      receiptForm.reset({ amount: "", paymentType: "ADVANCE", paymentDate: dateInputValue() });
    } else {
      onRecordPaymentOpenChange?.(false);
    }
  }

  async function submitReceipt(values: ReceiptValues) {
    setReceiptError("");
    const paymentDate = new Date(`${values.paymentDate}T12:00:00`).toISOString();
    try {
      if (editingPayment) {
        await updatePayment.mutateAsync({
          paymentId: editingPayment.id,
          payload: {
            amount: values.amount,
            paymentType: values.paymentType === (editingPayment.paymentType ?? "OTHER") ? undefined : values.paymentType,
            paymentDate: values.paymentDate === dateInputValue(new Date(editingPayment.paymentDate))
              ? editingPayment.paymentDate
              : paymentDate,
            updatedAt: editingPayment.updatedAt,
          },
        });
      } else {
        await createPayment.mutateAsync({
          amount: values.amount,
          paymentType: values.paymentType,
          paymentMethod: "BANK_TRANSFER",
          paymentDate,
          referenceNumber: null,
          notes: null,
        });
        receiptForm.reset({ ...values, amount: "" });
      }
      closeReceipt();
    } catch (error) {
      setReceiptError(getApiErrorMessage(error, editingPayment ? "Unable to edit payment." : "Unable to record payment."));
    }
  }

  async function submitReversal(event: React.FormEvent) {
    event.preventDefault();
    setMutationError("");
    try {
      await reverse.mutateAsync({ paymentId: reversalPayment, reason: reversalReason.trim() });
      setReversalPayment("");
      setReversalReason("");
    } catch (error) {
      setMutationError(getApiErrorMessage(error, "Unable to reverse receipt."));
    }
  }

  return (
    <div className="h-full flex flex-col gap-4">
      {mutationError && (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {mutationError}
        </div>
      )}

      <Card className="flex-1 overflow-hidden shadow-xs flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-3 space-y-0">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-semibold tracking-tight text-foreground">
              Payment history
            </CardTitle>
            <Badge variant="secondary" className="rounded-full px-2 py-0 text-[11px] font-medium tabular-nums">
              {paymentsLoading ? <Skeleton className="h-3 w-4" /> : paymentData?.length ?? "—"}
            </Badge>
          </div>
          {(activeInvoice || canCreateInvoice) && (
            <Button
              size="sm"
              variant="outline"
              disabled={isOpeningInvoice}
              onClick={() => void handleOpenInvoice()}
              className="h-8 gap-1.5 text-xs font-semibold shrink-0"
            >
              {isOpeningInvoice ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="size-3.5" aria-hidden="true" />
              )}
              {isOpeningInvoice
                ? "Generating…"
                : activeInvoice
                  ? "View Invoice"
                  : "Invoice"}
            </Button>
          )}
        </CardHeader>

        <CardContent className="p-0 flex-1 flex flex-col">
          {!paymentsLoading && !paymentData ? (
            <div className="space-y-3 p-5">
              <p role="alert" className="text-sm text-destructive">Payment history could not be loaded.</p>
              <Button variant="outline" size="sm" disabled={paymentsFetching} onClick={() => void refetchPayments()}>
                Try again
              </Button>
            </div>
          ) : !paymentsLoading && payments.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <EmptyState size="sm" icon={CircleDollarSign} title="No payments recorded" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="pl-5 text-xs font-semibold text-muted-foreground">Received</TableHead>
                    <TableHead className="text-xs font-semibold text-muted-foreground">Payment type</TableHead>
                    <TableHead className="text-right text-xs font-semibold text-muted-foreground">Amount</TableHead>
                    <TableHead className="pr-5 text-right text-xs font-semibold text-muted-foreground">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody aria-busy={paymentsLoading || undefined}>
                  {paymentsLoading && Array.from({ length: 3 }, (_, index) => (
                    <TableRow key={index}>
                      <TableCell className="pl-5"><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                      <TableCell><Skeleton className="ml-auto h-4 w-16" /></TableCell>
                      <TableCell className="pr-5"><Skeleton className="ml-auto size-8" /></TableCell>
                    </TableRow>
                  ))}
                  {payments.map((p) => {
                    const active = p.status === "SUCCESS" && !p.reversedAt;
                    const typeLabel = p.paymentType
                      ? p.paymentType[0] + p.paymentType.slice(1).toLowerCase()
                      : "Other";
                    return (
                      <TableRow
                        key={p.id}
                        className={`transition-colors ${active ? "hover:bg-muted/25" : "bg-muted/20"}`}
                      >
                        <TableCell className="pl-5 py-3.5 whitespace-nowrap font-medium text-foreground">
                          {formatShortDate(p.paymentDate)}
                          {p.reversedAt && (
                            <p className="text-[11px] font-normal text-muted-foreground">
                              Reversed {formatShortDate(p.reversedAt)}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="py-3.5">
                          <p className="font-medium text-foreground">{typeLabel}</p>
                          {p.reversalReason && (
                            <p className="mt-0.5 max-w-52 text-[11px] text-muted-foreground">
                              {p.reversalReason}
                            </p>
                          )}
                        </TableCell>
                        <TableCell
                          className={`py-3.5 text-right font-semibold tabular-nums ${
                            active
                              ? "text-emerald-600 dark:text-emerald-400"
                              : p.reversedAt
                                ? "text-muted-foreground line-through"
                                : "text-muted-foreground"
                          }`}
                        >
                          {money(p.amount, p.currency, formatCurrency)}
                        </TableCell>
                        <TableCell className="pr-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {p.canEdit && !isClosed && (
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                title="Edit payment"
                                aria-label="Edit payment"
                                onClick={() => startEditing(p)}
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                              </Button>
                            )}
                            {canManage && !isClosed && active && (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                title="Reverse payment"
                                aria-label="Reverse payment"
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => {
                                  setReversalPayment(p.id);
                                  setReversalReason("");
                                }}
                              >
                                <RotateCcw className="size-3.5" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <FormModal
        open={openRecordPayment || Boolean(editingPayment)}
        onOpenChange={(open) => { if (!open && !isSavingReceipt) closeReceipt(); }}
        size="sm"
        title={editingPayment ? "Edit payment" : "Record payment"}
        description={editingPayment ? `Update payment ${editingPayment.paymentNumber}.` : "Enter the amount received, payment type, and date."}
      >
        <form onSubmit={receiptForm.handleSubmit(submitReceipt)} className="space-y-4">
          {receiptError && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {receiptError}
            </p>
          )}
          <Field label="Amount" required error={receiptForm.formState.errors.amount?.message}>
            <Input
              aria-label="Amount"
              aria-describedby={amountLocked ? "allocated-payment-amount-help" : undefined}
              inputMode="decimal"
              placeholder="Enter payment amount"
              readOnly={amountLocked}
              autoFocus={!amountLocked}
              {...receiptForm.register("amount")}
            />
            {amountLocked && (
              <p id="allocated-payment-amount-help" className="text-xs text-muted-foreground">
                This payment has allocations, so its amount is locked. You can update the payment type and date.
              </p>
            )}
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Payment type" required error={receiptForm.formState.errors.paymentType?.message}>
              <Select
                value={selectedPaymentType}
                onValueChange={(v) => receiptForm.setValue("paymentType", v as ReceiptValues["paymentType"], { shouldDirty: true })}
              >
                <SelectTrigger aria-label="Payment type" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {receiptSchema.shape.paymentType.options.map((v) => (
                    <SelectItem key={v} value={v}>
                      {v[0] + v.slice(1).toLowerCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Received date" required error={receiptForm.formState.errors.paymentDate?.message}>
              <Controller
                name="paymentDate"
                control={receiptForm.control}
                render={({ field }) => <DateInput {...field} aria-label="Received date" required />}
              />
            </Field>
          </div>
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" disabled={isSavingReceipt} onClick={closeReceipt}>
              <X className="w-4 h-4" />
              Cancel
            </Button>
            <Button type="submit" disabled={isSavingReceipt || (Boolean(editingPayment) && !receiptForm.formState.isDirty)}>
              {isSavingReceipt ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {isSavingReceipt ? "Saving…" : editingPayment ? "Save changes" : "Record payment"}
            </Button>
          </DialogFooter>
        </form>
      </FormModal>

      <Dialog open={Boolean(reversalPayment)} onOpenChange={(open) => { if (!open) setReversalPayment(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse payment receipt</DialogTitle>
            <DialogDescription>
              This keeps the receipt in history and removes it from active totals. A reason is required.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitReversal} className="space-y-3">
            <Field label="Reason" required>
              <Textarea
                required
                minLength={3}
                maxLength={1000}
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReversalPayment("")}>
                <X className="w-4 h-4" />
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={reversalReason.trim().length < 3 || reverse.isPending}
              >
                {reverse.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                {reverse.isPending ? "Reversing…" : "Reverse receipt"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {previewInvoiceId && (
        <InvoiceDetailModal
          invoiceId={previewInvoiceId}
          isOpen={Boolean(previewInvoiceId)}
          onClose={() => {
            setPreviewInvoiceId(null);
            queryClient.invalidateQueries({ queryKey: ["crm-invoices"] });
            queryClient.invalidateQueries({ queryKey: ["projects"] });
          }}
        />
      )}
    </div>
  );
}

function Field({
  label,
  error,
  required = false,
  className,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`grid gap-1.5 ${className ?? ""}`}>
      <Label>
        {label}
        {required && (
          <span className="ml-0.5 text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
