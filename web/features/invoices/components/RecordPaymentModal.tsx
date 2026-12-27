"use client";

import React, { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { DateInput } from "@/shared/ui/date-picker";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { FormModal } from "@/shared/components/crm/FormModal";
import { useRecordPayment } from "@/shared/hooks/use-invoices";
import { useCurrency } from "@/shared/hooks/use-currency";
import type { InvoiceType } from "@/shared/types/invoice";
import { toast } from "sonner";

interface RecordPaymentModalProps {
  invoice: InvoiceType | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const PAYMENT_METHODS = [
  { value: "BANK_TRANSFER", label: "Bank Transfer (NEFT/RTGS/IMPS)" },
  { value: "UPI", label: "UPI" },
  { value: "CARD", label: "Card" },
  { value: "CASH", label: "Cash" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
] as const;

export function RecordPaymentModal({
  invoice,
  isOpen,
  onClose,
  onSuccess,
}: RecordPaymentModalProps) {
  const { formatCurrency } = useCurrency();
  const { mutateAsync: recordPaymentMutate, isPending } = useRecordPayment();

  const balanceDue = Math.max(0, Number(invoice?.balanceAmount ?? 0));
  const resetKey = isOpen && invoice ? `${invoice.id}:${balanceDue}` : null;
  const [prevResetKey, setPrevResetKey] = useState<string | null>(resetKey);
  const [amount, setAmount] = useState(balanceDue > 0 ? balanceDue.toFixed(2) : "");
  const [paymentMethod, setPaymentMethod] = useState<string>("BANK_TRANSFER");
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().split("T")[0]
  );
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (isOpen && invoice) {
      setAmount(balanceDue > 0 ? balanceDue.toFixed(2) : "");
      setPaymentMethod("BANK_TRANSFER");
      setPaymentDate(new Date().toISOString().split("T")[0]);
      setReferenceNumber("");
      setNotes("");
    }
  }

  if (!invoice) return null;

  const parsedAmount = Number(amount);
  const isAmountValid =
    amount.trim() !== "" &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount <= balanceDue + 0.001;
  const isSubmitDisabled = isPending || balanceDue <= 0 || !isAmountValid || !paymentDate;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Please enter a valid payment amount greater than 0.");
      return;
    }
    if (parsedAmount > balanceDue + 0.001) {
      toast.error(
        `Amount cannot exceed balance due (${formatCurrency(balanceDue, invoice.currency)}).`
      );
      return;
    }
    try {
      await recordPaymentMutate({
        invoiceId: invoice.id,
        payload: {
          amount: parsedAmount,
          currency: invoice.currency || "INR",
          paymentMethod,
          paymentDate,
          referenceNumber: referenceNumber.trim() || undefined,
          notes: notes.trim() || undefined,
          status: "SUCCESS",
        },
      });
      onSuccess?.();
      onClose();
    } catch {
      // Error toast handled by mutation hook
    }
  };

  return (
    <FormModal
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
      title="Record Payment"
      description={`Record a payment for invoice ${invoice.invoiceNumber || ""}. Balance due: ${formatCurrency(balanceDue, invoice.currency)}.`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Total Amount</span>
            <span className="font-mono font-semibold text-foreground">
              {formatCurrency(invoice.totalAmount || invoice.amount || 0, invoice.currency)}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-muted-foreground">Already Received</span>
            <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
              {formatCurrency(invoice.paidAmount || 0, invoice.currency)}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-border pt-1.5">
            <span className="font-medium text-foreground">Balance Due</span>
            <span className="font-mono font-bold text-foreground">
              {formatCurrency(balanceDue, invoice.currency)}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="payment-amount" required className="text-xs font-semibold">
              Amount Received
            </Label>
            <button
              type="button"
              onClick={() => setAmount(balanceDue.toFixed(2))}
              className="crm-type-caption font-medium text-primary hover:underline cursor-pointer"
            >
              Pay full balance
            </button>
          </div>
          <Input
            id="payment-amount"
            type="number"
            step="0.01"
            min="0.01"
            max={balanceDue}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="font-mono"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="payment-method" required className="text-xs font-semibold">
              Payment Method
            </Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger id="payment-method" className="cursor-pointer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m.value} value={m.value} className="text-xs cursor-pointer">
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="payment-date" required className="text-xs font-semibold">
              Payment Date
            </Label>
            <DateInput
              id="payment-date"
              value={paymentDate}
              onChange={(value) => setPaymentDate(value)}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="payment-ref" className="text-xs font-semibold">
            Reference / UTR / Cheque # (optional)
          </Label>
          <Input
            id="payment-ref"
            placeholder="e.g. UTR1234567890"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="payment-notes" className="text-xs font-semibold">
            Notes (optional)
          </Label>
          <Textarea
            id="payment-notes"
            placeholder="Any payment remarks..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
          />
        </div>

        <div className="crm-modal-actions flex items-center justify-end gap-3 pt-4 border-t border-border">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
            <X className="size-3.5" aria-hidden="true" />
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitDisabled}>
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="size-3.5" aria-hidden="true" />
            )}
            Save Payment
          </Button>
        </div>
      </form>
    </FormModal>
  );
}
