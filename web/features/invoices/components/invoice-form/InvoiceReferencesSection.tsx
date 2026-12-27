"use client";

import React from "react";
import { User, Building2, FileText, Sparkles, X } from "lucide-react";
import { Label } from "@/shared/ui/label";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { CustomerType } from "@/shared/types/customer";
import { PipelineLeadType } from "@/shared/types/pipeline";
import { QuotationType } from "@/shared/types/quotation";
import { useCurrency } from "@/shared/hooks/use-currency";

interface CompanyOption {
  id: string;
  name: string;
}

interface InvoiceReferencesSectionProps {
  customerId: string;
  companyId: string;
  dealId: string;
  quotationId: string;
  customers: CustomerType[];
  companies: CompanyOption[];
  deals: PipelineLeadType[];
  quotations: QuotationType[];
  onCustomerChange: (id: string) => void;
  onQuotationChange: (id: string) => void;
  onClearQuotation: () => void;
}

export function InvoiceReferencesSection({
  customerId,
  companyId,
  dealId,
  quotationId,
  customers,
  companies,
  deals,
  quotations,
  onCustomerChange,
  onQuotationChange,
  onClearQuotation,
}: InvoiceReferencesSectionProps) {
  const { formatCurrency } = useCurrency();

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const selectedCompany = companies.find((c) => c.id === companyId);
  const selectedDeal = deals.find((d) => d.id === dealId);
  const selectedQuotation = quotations.find((q) => q.id === quotationId);

  const hasAutoFilledDetails = Boolean(selectedCustomer || selectedCompany || selectedDeal);

  return (
    <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-1.5 flex h-5 items-center justify-between gap-2">
            <Label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
              Import from Quotation
            </Label>
            {quotationId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearQuotation}
                className="h-5 gap-1 px-1.5 crm-type-caption text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
                Clear
              </Button>
            )}
          </div>
          <Select value={quotationId} onValueChange={onQuotationChange}>
            <SelectTrigger className="h-9 w-full min-w-0 bg-background text-xs">
              <SelectValue placeholder="Select a quotation to auto-fill details" />
            </SelectTrigger>
            <SelectContent className="max-h-60">
              {quotations.map((q: QuotationType) => (
                <SelectItem key={q.id} value={q.id} className="text-xs">
                  {q.quoteId || q.quoteNumber || "Quote"} — {q.client}
                  {q.amountValue ? ` (${formatCurrency(q.amountValue, q.currency)})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-0">
          <div className="mb-1.5 flex h-5 items-center gap-2">
            <Label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <User className="h-3.5 w-3.5 shrink-0 text-primary" />
              Customer / Contact
            </Label>
          </div>
          <Select value={customerId} onValueChange={onCustomerChange}>
            <SelectTrigger className="h-9 w-full min-w-0 bg-background text-xs">
              <SelectValue placeholder="Or select a customer directly" />
            </SelectTrigger>
            <SelectContent className="max-h-60">
              {customers.map((c: CustomerType) => (
                <SelectItem key={c.id} value={c.id} className="text-xs">
                  {c.name}
                  {c.company ? ` (${c.company})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {hasAutoFilledDetails && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
          {selectedCustomer && (
            <Badge variant="secondary" className="max-w-full gap-1.5 px-2.5 py-1 crm-type-caption font-medium">
              <User className="h-3 w-3 shrink-0 text-primary" />
              <span className="truncate">{selectedCustomer.name}</span>
            </Badge>
          )}
          {selectedCompany && (
            <Badge variant="secondary" className="max-w-full gap-1.5 px-2.5 py-1 crm-type-caption font-medium">
              <Building2 className="h-3 w-3 shrink-0 text-primary" />
              <span className="truncate">{selectedCompany.name}</span>
            </Badge>
          )}
          {selectedDeal && (
            <Badge variant="secondary" className="max-w-full gap-1.5 px-2.5 py-1 crm-type-caption font-medium">
              <Sparkles className="h-3 w-3 shrink-0 text-primary" />
              <span className="truncate">
                {selectedDeal.name}
                {selectedDeal.valueAmount ? ` (${formatCurrency(selectedDeal.valueAmount)})` : ""}
              </span>
            </Badge>
          )}
          {selectedQuotation && !selectedDeal && selectedQuotation.dealName && (
            <Badge variant="secondary" className="max-w-full gap-1.5 px-2.5 py-1 crm-type-caption font-medium">
              <Sparkles className="h-3 w-3 shrink-0 text-primary" />
              <span className="truncate">{selectedQuotation.dealName}</span>
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}
