"use client";

import type React from "react";
import { useState } from "react";
import { Check, CircleDollarSign, Loader2, RotateCcw, X } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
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
} from "@/shared/hooks/use-projects";
import type { ProjectRecord } from "@/shared/types/project";
import { formatShortDate } from "../utils/project-display";

const receiptSchema = z.object({
  amount: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount with up to two decimals.")
    .refine((value) => Number(value) > 0, "Amount must be greater than zero."),
  paymentType: z.enum(["ADVANCE", "PARTIAL", "MILESTONE", "FINAL", "OTHER"]),
  paymentDate: z.string().min(1),
});
type ReceiptValues = z.infer<typeof receiptSchema>;

function todayInput() {
  const d = new Date();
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
  const { formatCurrency } = useCurrency();
  const [reversalPayment, setReversalPayment] = useState("");
  const [reversalReason, setReversalReason] = useState("");
  const [mutationError, setMutationError] = useState("");

  const {
    data: payments = [],
    isLoading: paymentsLoading,
    isError: paymentsError,
  } = useProjectPayments(project.id, enabled);

  const isClosed = project.status === "CLOSED";
  const createPayment = useCreateProjectPayment(project.id);
  const reverse = useReverseProjectReceipt(project.id);

  const receiptForm = useForm<ReceiptValues>({
    resolver: zodResolver(receiptSchema),
    defaultValues: { amount: "", paymentType: "ADVANCE", paymentDate: todayInput() },
  });
  const selectedPaymentType = useWatch({ control: receiptForm.control, name: "paymentType" });

  async function submitReceipt(values: ReceiptValues) {
    setMutationError("");
    try {
      await createPayment.mutateAsync({
        amount: values.amount,
        paymentType: values.paymentType,
        paymentMethod: "BANK_TRANSFER",
        paymentDate: new Date(`${values.paymentDate}T12:00:00`).toISOString(),
        referenceNumber: null,
        notes: null,
      });
      receiptForm.reset({ ...values, amount: "" });
      onRecordPaymentOpenChange?.(false);
    } catch (error) {
      setMutationError(getApiErrorMessage(error, "Unable to record payment."));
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
    <div className="space-y-4">
      {mutationError && (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {mutationError}
        </div>
      )}

      <Card className="overflow-hidden shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border/60 bg-muted/20 px-5 py-3.5">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base font-semibold">Payment History</CardTitle>
              <Badge variant="secondary" className="rounded-full px-2 py-0 text-[11px] font-medium tabular-nums">
                {payments.length}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">Recorded payments for this project.</p>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {paymentsLoading ? (
            <div className="p-5">
              <Skeleton className="h-32 w-full rounded-lg" />
            </div>
          ) : paymentsError ? (
            <div className="p-5">
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                Payment history could not be loaded.
              </p>
            </div>
          ) : payments.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 px-4 text-center">
              <div className="flex size-10 items-center justify-center rounded-full bg-muted/70 text-muted-foreground">
                <CircleDollarSign className="size-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">No payments recorded yet</p>
                <p className="text-xs text-muted-foreground">
                  Use Record Payment above to log the first payment for this project.
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="pl-5 text-xs font-semibold text-muted-foreground">Received</TableHead>
                    <TableHead className="text-xs font-semibold text-muted-foreground">Type / Receipt</TableHead>
                    <TableHead className="text-right text-xs font-semibold text-muted-foreground">Amount</TableHead>
                    <TableHead className="pr-5 text-right text-xs font-semibold text-muted-foreground">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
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
                          <p className="font-mono text-xs text-muted-foreground">{p.paymentNumber}</p>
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
                          {canManage && !isClosed && active && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => {
                                setReversalPayment(p.id);
                                setReversalReason("");
                              }}
                            >
                              <RotateCcw className="mr-1.5 size-3.5" />
                              Reverse
                            </Button>
                          )}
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

      <Dialog open={openRecordPayment} onOpenChange={onRecordPaymentOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
            <DialogDescription>Enter the amount received, payment type, and date.</DialogDescription>
          </DialogHeader>
          <form onSubmit={receiptForm.handleSubmit(submitReceipt)} className="space-y-4">
            <Field label="Amount" error={receiptForm.formState.errors.amount?.message}>
              <Input inputMode="decimal" placeholder="0.00" autoFocus {...receiptForm.register("amount")} />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Payment type" error={receiptForm.formState.errors.paymentType?.message}>
                <Select
                  value={selectedPaymentType}
                  onValueChange={(v) => receiptForm.setValue("paymentType", v as ReceiptValues["paymentType"])}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["ADVANCE", "PARTIAL", "MILESTONE", "FINAL", "OTHER"].map((v) => (
                      <SelectItem key={v} value={v}>
                        {v[0] + v.slice(1).toLowerCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Received date" error={receiptForm.formState.errors.paymentDate?.message}>
                <Input type="date" {...receiptForm.register("paymentDate")} />
              </Field>
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => onRecordPaymentOpenChange?.(false)}>
                <X className="w-4 h-4" />
                Cancel
              </Button>
              <Button type="submit" disabled={createPayment.isPending}>
                {createPayment.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {createPayment.isPending ? "Saving…" : "Record payment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(reversalPayment)} onOpenChange={(open) => { if (!open) setReversalPayment(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse payment receipt</DialogTitle>
            <DialogDescription>
              This keeps the receipt in history and removes it from active totals. A reason is required.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitReversal} className="space-y-3">
            <Field label="Reason">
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
    </div>
  );
}

function Field({
  label,
  error,
  className,
  children,
}: {
  label: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`grid gap-1.5 ${className ?? ""}`}>
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
