"use client";

import React, { useState, useMemo } from "react";
import { Info, CheckCircle2, FileText, Loader2, X, Eye, ArrowLeft } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { FormModal } from "@/shared/components/crm/FormModal";
import { useCreateInvoice, useInvoiceSettings } from "@/shared/hooks/use-invoices";
import { useCustomers, useCompanies, useDeals, useQuotations } from "@/shared/hooks/use-crm";
import { useWorkspace } from "@/shared/hooks/use-settings";
import { InvoiceType } from "@/shared/types/invoice";
import { QuotationProjectItem, QuotationStructuredPayload, QuotationType } from "@/shared/types/quotation";
import { PipelineLeadType } from "@/shared/types/pipeline";
import { CustomerType } from "@/shared/types/customer";
import { toast } from "sonner";

import { LineItemState, InvoiceTotals } from "./invoice-form/invoice-types";
import { InvoiceReferencesSection } from "./invoice-form/InvoiceReferencesSection";
import { InvoiceDatesSection } from "./invoice-form/InvoiceDatesSection";
import { InvoiceLineItemsTable } from "./invoice-form/InvoiceLineItemsTable";
import { InvoiceSummaryPanel } from "./invoice-form/InvoiceSummaryPanel";
import { InvoiceDocument } from "./InvoiceDocument";

interface CompanyOption {
  id: string;
  name: string;
}

interface CreateInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCustomerId?: string;
  initialCompanyId?: string;
  initialDealId?: string;
  initialProjectId?: string;
  initialQuotationId?: string;
}

export function CreateInvoiceModal({
  isOpen,
  onClose,
  initialCustomerId,
  initialCompanyId,
  initialDealId,
  initialProjectId,
  initialQuotationId,
}: CreateInvoiceModalProps) {
  const { data: settingsData } = useInvoiceSettings();
  const settings = settingsData?.data;
  const { data: workspace } = useWorkspace();
  const { data: customersData } = useCustomers();
  const { data: companiesData } = useCompanies();
  const { data: dealsData } = useDeals();
  const { data: quotationsData } = useQuotations();
  const { mutateAsync: createInvoiceMutate, isPending: isSubmitting } = useCreateInvoice();

  const safeCustomers = useMemo<CustomerType[]>(
    () => (Array.isArray(customersData) ? (customersData as CustomerType[]) : (customersData?.customers as CustomerType[]) || []),
    [customersData]
  );
  const safeCompanies = useMemo<CompanyOption[]>(
    () => (Array.isArray(companiesData) ? (companiesData as CompanyOption[]) : (companiesData?.companies as CompanyOption[]) || []),
    [companiesData]
  );
  const safeDeals = useMemo<PipelineLeadType[]>(
    () => (Array.isArray(dealsData) ? (dealsData as PipelineLeadType[]) : (dealsData?.deals as PipelineLeadType[]) || []),
    [dealsData]
  );
  const safeQuotations = useMemo<QuotationType[]>(
    () => (Array.isArray(quotationsData) ? (quotationsData as QuotationType[]) : (quotationsData?.quotations as QuotationType[]) || []),
    [quotationsData]
  );

  // ─── Form State ────────────────────────────────────────────────────────────
  const [customerId, setCustomerId] = useState(initialCustomerId || "");
  const [companyId, setCompanyId] = useState(initialCompanyId || "");
  const [dealId, setDealId] = useState(initialDealId || "");
  const [quotationId, setQuotationId] = useState(initialQuotationId || "");
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().split("T")[0];
  });
  const [paymentTerms, setPaymentTerms] = useState("NET15");
  const [currency, setCurrency] = useState("INR");
  const [notes, setNotes] = useState(() => settings?.defaultNotes || "");
  const [termsAndConditions, setTermsAndConditions] = useState(() => settings?.defaultTerms || "");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const defaultTax = settings?.defaultTaxRate ?? 18;

  const [items, setItems] = useState<LineItemState[]>([
    {
      id: "item_1",
      name: "",
      description: "",
      quantity: 1,
      unit: "unit",
      unitPrice: 0,
      discountType: "PERCENTAGE",
      discountValue: 0,
      taxRate: defaultTax,
    },
  ]);

  // Async settings sync
  const [prevSettings, setPrevSettings] = useState(settings);
  if (settings && settings !== prevSettings) {
    setPrevSettings(settings);
    if (!notes && settings.defaultNotes) setNotes(settings.defaultNotes);
    if (!termsAndConditions && settings.defaultTerms) setTermsAndConditions(settings.defaultTerms);
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────
  const resolveCompanyId = (
    preferredCompanyId?: string | null,
    companyName?: string | null
  ): string => {
    if (preferredCompanyId && safeCompanies.some((c) => c.id === preferredCompanyId)) {
      return preferredCompanyId;
    }
    const normalized = companyName?.trim().toLowerCase();
    if (normalized) {
      const byName = safeCompanies.find((c) => c.name.trim().toLowerCase() === normalized);
      if (byName) return byName.id;
    }
    return "";
  };

  const resolveDealId = (
    preferredDealId?: string | null,
    dealName?: string | null
  ): string => {
    if (preferredDealId && safeDeals.some((d) => d.id === preferredDealId)) {
      return preferredDealId;
    }
    const normalized = dealName?.trim().toLowerCase();
    if (normalized) {
      const byName = safeDeals.find((d) => d.name.trim().toLowerCase() === normalized);
      if (byName) return byName.id;
    }
    return preferredDealId || "";
  };

  const applyQuotation = (found: QuotationType, explicitCustomerId?: string) => {
    setQuotationId(found.id);

    const leadEmail = (found.leadDetails?.email || found.customerEmail || "").trim().toLowerCase();
    const companyLabel = (
      found.customerCompany ||
      found.leadDetails?.company ||
      found.client ||
      ""
    )
      .trim()
      .toLowerCase();

    const matchedCustomer =
      (explicitCustomerId
        ? safeCustomers.find((c) => c.id === explicitCustomerId)
        : undefined) ||
      (found.customerId
        ? safeCustomers.find((c) => c.id === found.customerId)
        : undefined) ||
      (leadEmail
        ? safeCustomers.find((c) => (c.email || "").trim().toLowerCase() === leadEmail)
        : undefined) ||
      (companyLabel
        ? safeCustomers.find(
            (c) =>
              (c.company || "").trim().toLowerCase() === companyLabel ||
              (c.name || "").trim().toLowerCase() === companyLabel
          )
        : undefined);

    setCustomerId(explicitCustomerId || matchedCustomer?.id || found.customerId || "");
    setCompanyId(
      resolveCompanyId(
        matchedCustomer?.companyId,
        found.customerCompany || found.leadDetails?.company || matchedCustomer?.company || found.client
      )
    );

    const structuredProjects: QuotationProjectItem[] = Array.isArray(found.projects) && found.projects.length > 0
      ? found.projects
      : !Array.isArray(found.items) && found.items && Array.isArray((found.items as QuotationStructuredPayload).projects)
        ? (found.items as QuotationStructuredPayload).projects
        : [];

    const firstProjectDealId = structuredProjects.find((p) => p.dealId)?.dealId;
    setDealId(resolveDealId(found.dealId || firstProjectDealId, found.dealName));

    if (found.currency) {
      setCurrency(found.currency);
    }

    if (found.notes && found.notes.trim()) {
      setNotes(found.notes.trim());
    }

    const quoteTaxRate =
      typeof found.tax === "number" && found.tax > 0 && found.tax <= 100
        ? found.tax
        : undefined;
    const fallbackTaxRate = quoteTaxRate ?? defaultTax;

    if (Array.isArray(found.items) && found.items.length > 0) {
      setItems(
        found.items.map((it: Record<string, unknown>, idx: number) => {
          const itemTax = Number(it.taxRate);
          const resolvedTax = Number.isFinite(itemTax) && itemTax > 0 ? itemTax : fallbackTaxRate;
          const itemDisc = Number(it.discount ?? it.discountValue);
          return {
            id: `quote_item_${idx}`,
            name: String(it.name || it.item || "Quotation Item"),
            description: String(it.description || ""),
            quantity: Number(it.quantity || it.qty) || 1,
            unit: String(it.unit || "unit"),
            unitPrice: Number(it.rate || it.unitPrice || it.price) || 0,
            discountType: "PERCENTAGE" as const,
            discountValue: Number.isFinite(itemDisc) && itemDisc > 0 ? Math.min(100, itemDisc) : 0,
            taxRate: resolvedTax,
          };
        })
      );
    } else if (structuredProjects.length > 0) {
      setItems(
        structuredProjects.map((proj, idx) => {
          const amount = Number(proj.amount) || 0;
          const allocDisc = Number(proj.allocatedDiscount) || 0;
          const discPct =
            amount > 0 && allocDisc > 0
              ? Math.min(100, Math.round((allocDisc / amount) * 10000) / 100)
              : 0;

          const serviceNames = Array.isArray(proj.services)
            ? proj.services.map((s) => s.name).filter(Boolean).join(", ")
            : "";

          return {
            id: `quote_proj_${idx}`,
            name: proj.name || "Quotation Item",
            description: proj.description?.trim() || serviceNames,
            quantity: 1,
            unit: "project",
            unitPrice: amount,
            discountType: "PERCENTAGE" as const,
            discountValue: discPct,
            taxRate: fallbackTaxRate,
          };
        })
      );
    }
  };

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const handleCustomerChange = (cId: string) => {
    setCustomerId(cId);
    const found = safeCustomers.find((c: CustomerType) => c.id === cId);
    const resolvedCompId = resolveCompanyId(found?.companyId, found?.company);
    setCompanyId(resolvedCompId);

    if (!found) return;

    const custEmail = (found.email || "").trim().toLowerCase();
    const custCompany = (found.company || "").trim().toLowerCase();
    const custName = (found.name || "").trim().toLowerCase();

    const matchingQuotes = safeQuotations.filter((q) => {
      if (q.customerId && q.customerId === cId) return true;
      const qEmail = (q.customerEmail || q.leadDetails?.email || "").trim().toLowerCase();
      if (custEmail && qEmail && qEmail === custEmail) return true;
      const qCompany = (q.customerCompany || q.leadDetails?.company || q.client || "").trim().toLowerCase();
      if (custCompany && qCompany && qCompany === custCompany) return true;
      if (custName && qCompany && qCompany === custName) return true;
      return false;
    });

    if (matchingQuotes.length > 0) {
      const statusRank = (status: string) => {
        switch (status.toUpperCase()) {
          case "ACCEPTED":
            return 0;
          case "SENT":
            return 1;
          case "DRAFT":
            return 2;
          default:
            return 3;
        }
      };
      const bestQuote = [...matchingQuotes].sort(
        (a, b) => statusRank(a.status || "") - statusRank(b.status || "")
      )[0];
      applyQuotation(bestQuote, cId);
      return;
    }

    // No matching quotation — clear stale quotation link and try matching a deal
    if (quotationId) {
      setQuotationId("");
    }
    const matchingDeal = safeDeals.find((d) => {
      const dCompany = (d.company || "").trim().toLowerCase();
      return (
        (custCompany && dCompany && dCompany === custCompany) ||
        (custName && dCompany && dCompany === custName)
      );
    });
    setDealId(matchingDeal?.id || "");
  };

  const handleQuotationChange = (qId: string) => {
    const found = safeQuotations.find((q: QuotationType) => q.id === qId);
    if (!found) {
      setQuotationId("");
      return;
    }
    applyQuotation(found);
  };

  const handleClearQuotation = () => {
    setQuotationId("");
    setDealId("");
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `item_${Date.now()}`,
        name: "",
        description: "",
        quantity: 1,
        unit: "unit",
        unitPrice: 0,
        discountType: "PERCENTAGE",
        discountValue: 0,
        taxRate: defaultTax,
      },
    ]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) {
      toast.error("Invoice must have at least one line item.");
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const updateItem = <K extends keyof LineItemState>(index: number, field: K, value: LineItemState[K]) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  // ─── Dirty Tracking ────────────────────────────────────────────────────────
  const isDirty = useMemo(() => {
    const hasCustomerChanged = customerId !== (initialCustomerId || "");
    const hasCompanyChanged = companyId !== (initialCompanyId || "");
    const hasDealChanged = dealId !== (initialDealId || "");
    const hasQuotationChanged = quotationId !== (initialQuotationId || "");
    const hasNotes = Boolean(notes && notes !== (settings?.defaultNotes || ""));
    const hasTerms = Boolean(termsAndConditions && termsAndConditions !== (settings?.defaultTerms || ""));
    const hasItemData =
      items.length > 1 ||
      Boolean(items[0]?.name.trim()) ||
      Number(items[0]?.unitPrice) > 0 ||
      Boolean(items[0]?.description?.trim());
    return hasCustomerChanged || hasCompanyChanged || hasDealChanged || hasQuotationChanged || hasNotes || hasTerms || hasItemData;
  }, [customerId, initialCustomerId, companyId, initialCompanyId, dealId, initialDealId, quotationId, initialQuotationId, notes, settings?.defaultNotes, termsAndConditions, settings?.defaultTerms, items]);

  // ─── Live Totals ───────────────────────────────────────────────────────────
  const calculatedTotals = useMemo((): InvoiceTotals => {
    const itemCalculations = items.map((it) => {
      const qty = Math.max(0, Number(it.quantity) || 0);
      const rate = Math.max(0, Number(it.unitPrice) || 0);
      const gross = qty * rate;
      let discAmt = 0;
      if (it.discountType === "PERCENTAGE") {
        discAmt = gross * (Math.min(100, Math.max(0, Number(it.discountValue) || 0)) / 100);
      } else {
        discAmt = Math.min(gross, Math.max(0, Number(it.discountValue) || 0));
      }
      const lineTaxable = Math.max(0, gross - discAmt);
      const taxRate = Math.max(0, Number(it.taxRate) || 0);
      const taxAmt = lineTaxable * (taxRate / 100);
      const lineTotal = lineTaxable + taxAmt;
      return { gross, discAmt, lineTaxable, taxAmt, lineTotal };
    });

    const totals = itemCalculations.reduce(
      (acc, curr) => ({
        subtotal: acc.subtotal + curr.gross,
        totalDiscount: acc.totalDiscount + curr.discAmt,
        taxable: acc.taxable + curr.lineTaxable,
        totalTax: acc.totalTax + curr.taxAmt,
      }),
      { subtotal: 0, totalDiscount: 0, taxable: 0, totalTax: 0 }
    );

    const cgst = totals.totalTax / 2;
    const sgst = totals.totalTax / 2;
    const rawTotal = totals.taxable + totals.totalTax;
    const roundedTotal = Math.round(rawTotal);
    const roundOff = Math.round((roundedTotal - rawTotal) * 100) / 100;

    return {
      subtotal: totals.subtotal,
      totalDiscount: totals.totalDiscount,
      taxable: totals.taxable,
      cgst,
      sgst,
      totalTax: totals.totalTax,
      roundOff,
      totalAmount: roundedTotal,
      itemCalculations,
    };
  }, [items]);

  // ─── Preview Document ──────────────────────────────────────────────────────
  const previewInvoice = useMemo<InvoiceType>(() => {
    const selectedCustomer = safeCustomers.find((c) => c.id === customerId) || null;
    const selectedCompany = safeCompanies.find((c) => c.id === companyId) || null;
    const selectedDeal = safeDeals.find((d) => d.id === dealId) || null;
    const selectedQuotation = safeQuotations.find((q) => q.id === quotationId) || null;

    const prefix = settings?.invoicePrefix || "INV-";
    const previewNumber = settings?.nextInvoiceNumber
      ? `${prefix}${String(settings.nextInvoiceNumber).padStart(4, "0")}`
      : `${prefix}DRAFT`;

    const companyAddress = [
      settings?.billingAddress,
      settings?.city,
      settings?.state,
      settings?.postalCode,
    ]
      .filter(Boolean)
      .join(", ");

    const nowIso = new Date().toISOString();

    return {
      id: "preview",
      invoiceNumber: previewNumber,
      invoiceDate: invoiceDate ? new Date(invoiceDate).toISOString() : nowIso,
      dueDate: dueDate ? new Date(dueDate).toISOString() : null,
      currency,
      paymentTerms,
      status: "DRAFT",
      subtotal: calculatedTotals.subtotal,
      discountAmount: calculatedTotals.totalDiscount,
      taxableAmount: calculatedTotals.taxable,
      cgstAmount: calculatedTotals.cgst,
      sgstAmount: calculatedTotals.sgst,
      roundOff: calculatedTotals.roundOff,
      totalAmount: calculatedTotals.totalAmount,
      paidAmount: 0,
      balanceAmount: calculatedTotals.totalAmount,
      notes: notes.trim() || null,
      termsAndConditions: termsAndConditions.trim() || null,
      createdAt: nowIso,
      updatedAt: nowIso,
      customer: selectedCustomer
        ? {
            id: selectedCustomer.id,
            name: selectedCustomer.name,
            company: selectedCustomer.company || null,
            email: selectedCustomer.email || null,
          }
        : null,
      company: selectedCompany
        ? {
            id: selectedCompany.id,
            name: selectedCompany.name,
          }
        : null,
      deal: selectedDeal
        ? {
            id: selectedDeal.id,
            name: selectedDeal.name,
          }
        : null,
      project: selectedQuotation?.dealName
        ? {
            id: selectedQuotation.id,
            name: selectedQuotation.dealName,
          }
        : null,
      items: items
        .map((it, idx) => ({ it, calc: calculatedTotals.itemCalculations[idx], idx }))
        .filter(({ it }) => it.name.trim() || Number(it.unitPrice) > 0)
        .map(({ it, calc, idx }) => ({
          id: it.id,
          name: it.name.trim() || "Untitled Item",
          description: it.description?.trim() || null,
          quantity: Number(it.quantity) || 1,
          unit: it.unit || "unit",
          unitPrice: Number(it.unitPrice) || 0,
          discountType: it.discountType,
          discountValue: Number(it.discountValue) || 0,
          discountAmount: calc?.discAmt ?? 0,
          taxRate: Number(it.taxRate) || 0,
          taxAmount: calc?.taxAmt ?? 0,
          lineTotal: calc?.lineTotal ?? 0,
          sortOrder: idx,
        })),
      branding: {
        name: settings?.legalName || workspace?.name || "Simpluxe",
        logo: workspace?.logo || null,
        address: companyAddress || null,
        gstin: settings?.gstin || null,
        pan: settings?.pan || null,
        template: "modern",
        showCompanyLogo: true,
        showCompanyAddress: true,
        showGSTIN: true,
      },
    };
  }, [
    safeCustomers,
    safeCompanies,
    safeDeals,
    safeQuotations,
    customerId,
    companyId,
    dealId,
    quotationId,
    settings,
    workspace,
    invoiceDate,
    dueDate,
    currency,
    paymentTerms,
    calculatedTotals,
    notes,
    termsAndConditions,
    items,
  ]);

  // ─── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async (targetStatus: "DRAFT" | "SENT") => {
    if (items.some((it) => !it.name.trim())) {
      toast.error("Please provide a name/description for all items.");
      return;
    }
    if (items.some((it) => Number(it.unitPrice) <= 0)) {
      toast.error("Item unit price must be greater than 0.");
      return;
    }
    try {
      await createInvoiceMutate({
        customerId: customerId || undefined,
        companyId: companyId || undefined,
        dealId: dealId || undefined,
        projectId: initialProjectId || undefined,
        quotationId: quotationId || undefined,
        invoiceDate,
        dueDate,
        paymentTerms,
        currency,
        status: targetStatus,
        notes,
        termsAndConditions,
        items: items.map((it, idx) => ({
          name: it.name.trim(),
          description: it.description?.trim() || undefined,
          quantity: Number(it.quantity) || 1,
          unit: it.unit || "unit",
          unitPrice: Number(it.unitPrice) || 0,
          discountType: it.discountType,
          discountValue: Number(it.discountValue) || 0,
          taxRate: Number(it.taxRate) || 0,
          sortOrder: idx,
        })),
      });
      onClose();
    } catch {
      // Error handled by hook toast
    }
  };

  return (
    <FormModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setIsPreviewOpen(false);
          onClose();
        }
      }}
      title={isPreviewOpen ? "Invoice Preview" : "Create Customer Invoice"}
      description={
        isPreviewOpen
          ? "Live preview of how this invoice will appear to your customer"
          : "Issue a GST-compliant tax invoice to a client organization or contact"
      }
      size="xl"
      isDirty={isDirty}
      footer={
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 w-full">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-primary shrink-0" />
            {isPreviewOpen
              ? "Draft preview — final invoice number and QR verification are assigned on save."
              : "Numbers and tax totals are verified server-side on creation."}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto justify-end">
            {isPreviewOpen ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsPreviewOpen(false)}
                disabled={isSubmitting}
                className="text-xs font-semibold gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Edit
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="text-xs font-semibold"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPreviewOpen(true)}
                  disabled={isSubmitting}
                  className="text-xs font-semibold gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </Button>
              </>
            )}
            <Button type="button" variant="secondary" size="sm" onClick={() => handleSubmit("DRAFT")} disabled={isSubmitting} className="text-xs font-semibold gap-1.5">
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              Save Draft
            </Button>
            <Button type="button" size="sm" onClick={() => handleSubmit("SENT")} disabled={isSubmitting} className="text-xs font-semibold gap-1.5">
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              Save &amp; Issue
            </Button>
          </div>
        </div>
      }
    >
      {isPreviewOpen ? (
        <div className="mx-auto max-w-3xl py-1">
          <InvoiceDocument invoice={previewInvoice} embedded />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Section 1: Customer & References */}
          <InvoiceReferencesSection
            customerId={customerId}
            companyId={companyId}
            dealId={dealId}
            quotationId={quotationId}
            customers={safeCustomers}
            companies={safeCompanies}
            deals={safeDeals}
            quotations={safeQuotations}
            onCustomerChange={handleCustomerChange}
            onQuotationChange={handleQuotationChange}
            onClearQuotation={handleClearQuotation}
          />

          {/* Section 2: Invoice Dates & Terms */}
          <InvoiceDatesSection
            invoiceDate={invoiceDate}
            dueDate={dueDate}
            paymentTerms={paymentTerms}
            currency={currency}
            setInvoiceDate={setInvoiceDate}
            setDueDate={setDueDate}
            setPaymentTerms={setPaymentTerms}
            setCurrency={setCurrency}
          />

          {/* Section 3: Line Items Table */}
          <InvoiceLineItemsTable
            items={items}
            currency={currency}
            itemCalculations={calculatedTotals.itemCalculations}
            onAddItem={addItem}
            onRemoveItem={removeItem}
            onUpdateItem={updateItem}
          />

          {/* Section 4: Notes & Financial Summary */}
          <InvoiceSummaryPanel
            notes={notes}
            termsAndConditions={termsAndConditions}
            currency={currency}
            totals={calculatedTotals}
            setNotes={setNotes}
            setTermsAndConditions={setTermsAndConditions}
          />
        </div>
      )}
    </FormModal>
  );
}
