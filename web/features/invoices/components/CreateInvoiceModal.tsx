"use client";

import React, { useState, useMemo } from "react";
import { Info, CheckCircle2, FileText, Loader2, X, Eye, ArrowLeft } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { FormModal } from "@/shared/components/crm/FormModal";
import { useQuotationSettings } from "@/shared/hooks/crm/use-quotation-settings";
import { useCreateInvoice, useInvoiceSettings } from "@/shared/hooks/use-invoices";
import { useCustomers, useCompanies, useDeals, useQuotations } from "@/shared/hooks/use-crm";
import { useWorkspace } from "@/shared/hooks/use-settings";
import { InvoiceType } from "@/shared/types/invoice";
import { QuotationType } from "@/shared/types/quotation";
import { PipelineLeadType } from "@/shared/types/pipeline";
import { CustomerType } from "@/shared/types/customer";
import { toast } from "sonner";

import { LineItemState, InvoiceTotals } from "./invoice-form/invoice-types";
import {
  buildPreviewInvoice,
  calculateInvoiceDraftTotals,
  findBestMatchingQuoteForCustomer,
  findMatchingDealForCustomer,
  mapQuotationToInvoiceDraft,
  resolveCompanyId,
  type CompanyOption,
} from "./invoice-form/create-invoice-helpers";
import { InvoiceReferencesSection } from "./invoice-form/InvoiceReferencesSection";
import { InvoiceDatesSection } from "./invoice-form/InvoiceDatesSection";
import { InvoiceLineItemsTable } from "./invoice-form/InvoiceLineItemsTable";
import { InvoiceSummaryPanel } from "./invoice-form/InvoiceSummaryPanel";
import { InvoiceDocument } from "./InvoiceDocument";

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
  const { data: quotationSettings } = useQuotationSettings(isOpen);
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

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const applyQuotation = (found: QuotationType, explicitCustomerId?: string) => {
    const draft = mapQuotationToInvoiceDraft(found, {
      customers: safeCustomers,
      companies: safeCompanies,
      deals: safeDeals,
      defaultTax,
      explicitCustomerId,
    });
    setQuotationId(draft.quotationId);
    setCustomerId(draft.customerId);
    setCompanyId(draft.companyId);
    setDealId(draft.dealId);
    if (draft.currency) setCurrency(draft.currency);
    if (draft.notes) setNotes(draft.notes);
    if (draft.items) setItems(draft.items);
  };

  const handleCustomerChange = (cId: string) => {
    setCustomerId(cId);
    const found = safeCustomers.find((c: CustomerType) => c.id === cId);
    setCompanyId(resolveCompanyId(safeCompanies, found?.companyId, found?.company));

    if (!found) return;

    const bestQuote = findBestMatchingQuoteForCustomer(safeQuotations, found);
    if (bestQuote) {
      applyQuotation(bestQuote, cId);
      return;
    }

    if (quotationId) setQuotationId("");
    const matchingDeal = findMatchingDealForCustomer(safeDeals, found);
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

  const calculatedTotals = useMemo<InvoiceTotals>(
    () => calculateInvoiceDraftTotals(items),
    [items]
  );

  const previewInvoice = useMemo<InvoiceType>(
    () =>
      buildPreviewInvoice({
        customers: safeCustomers,
        companies: safeCompanies,
        deals: safeDeals,
        quotations: safeQuotations,
        customerId,
        companyId,
        dealId,
        quotationId,
        settings,
        quotationBranding: quotationSettings
          ? {
              logo: quotationSettings.branding?.logo ?? quotationSettings.theme.logo ?? quotationSettings.workspaceLogo ?? null,
              accent: quotationSettings.branding?.accent ?? quotationSettings.theme.accentColor ?? null,
              template: quotationSettings.branding?.template ?? quotationSettings.theme.template ?? "modern",
              showCompanyLogo: quotationSettings.branding?.showCompanyLogo ?? quotationSettings.theme.showCompanyLogo ?? true,
              showCompanyAddress: quotationSettings.branding?.showCompanyAddress ?? quotationSettings.theme.showCompanyAddress ?? true,
              showGSTIN: quotationSettings.branding?.showGSTIN ?? quotationSettings.theme.showGSTIN ?? true,
            }
          : null,
        workspace,
        invoiceDate,
        dueDate,
        currency,
        paymentTerms,
        calculatedTotals,
        notes,
        termsAndConditions,
        items,
      }),
    [
      safeCustomers,
      safeCompanies,
      safeDeals,
      safeQuotations,
      customerId,
      companyId,
      dealId,
      quotationId,
      settings,
      quotationSettings,
      workspace,
      invoiceDate,
      dueDate,
      currency,
      paymentTerms,
      calculatedTotals,
      notes,
      termsAndConditions,
      items,
    ]
  );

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

          <InvoiceLineItemsTable
            items={items}
            currency={currency}
            itemCalculations={calculatedTotals.itemCalculations}
            onAddItem={addItem}
            onRemoveItem={removeItem}
            onUpdateItem={updateItem}
          />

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
