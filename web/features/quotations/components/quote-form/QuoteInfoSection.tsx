"use client";

import {
  BriefcaseBusiness,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
} from "lucide-react";
import { useFormContext } from "react-hook-form";
import { FieldIcon, FormInput } from "@/shared/components/form-fields";
import type { QuotationType } from "@/shared/types/quotation";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import type { QuoteValues } from "./quote-form-helpers";

interface LeadOption {
  id: string;
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  serviceRequired?: string | null;
  customerId?: string | null;
  valueAmount?: number;
}

interface DealOption {
  id: string;
  name: string;
}

export function QuoteInfoSection({
  hidden,
  initialData,
  pending,
  isMultiProject: _isMultiProject,
  projectCount: _projectCount,
  selectedLeadId,
  leadOptions,
  isFetchingLeads,
  leadSearch,
  setLeadSearch,
  onSelectLead,
  selectedCustomerId: _selectedCustomerId,
  showDealPicker,
  setShowDealPicker,
  selectedDealId,
  selectedDeal,
  dealOptions,
  dealSearch,
  setDealSearch,
  isFetchingDeals,
  isDealsError,
  refetchDeals,
  onSelectDeal,
}: {
  hidden: boolean;
  initialData?: QuotationType;
  pending: boolean;
  isMultiProject: boolean;
  projectCount: number;
  selectedLeadId?: string;
  leadOptions: LeadOption[];
  isFetchingLeads: boolean;
  leadSearch: string;
  setLeadSearch: (value: string) => void;
  onSelectLead: (leadId: string | undefined) => void;
  selectedCustomerId?: string;
  showDealPicker: boolean;
  setShowDealPicker: (value: boolean) => void;
  selectedDealId?: string;
  selectedDeal?: DealOption;
  dealOptions: DealOption[];
  dealSearch: string;
  setDealSearch: (value: string) => void;
  isFetchingDeals: boolean;
  isDealsError: boolean;
  refetchDeals: () => void;
  onSelectDeal: (dealId: string | undefined) => void;
}) {
  const form = useFormContext<QuoteValues>();

  return (
    <section
      hidden={hidden}
      className="rounded-xl border border-border bg-card shadow-xs"
      aria-labelledby="quotation-info"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
            <FileText className="size-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="quotation-info"
              tabIndex={-1}
              className="scroll-mt-8 text-sm font-semibold text-foreground sm:text-base"
            >
              Quotation information
            </h2>
            <p className="text-xs text-muted-foreground truncate">
              Select a lead, review customer details, and set the quotation date and validity.
            </p>
          </div>
        </div>
        <Badge
          variant="outline"
          className="hidden shrink-0 border-border bg-muted/40 text-muted-foreground font-mono crm-type-caption sm:inline-flex"
        >
          {initialData?.quoteId ?? "AUTO-NUMBER"}
        </Badge>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        {/* Lead & Customer Details */}
        <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
              <UserCheck className="size-4 text-muted-foreground" />
              Lead &amp; customer details
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <Select
                value={selectedLeadId ?? ""}
                onValueChange={(value) => {
                  const matched = leadOptions.find((l) => l.id === value);
                  onSelectLead(value);
                  form.setValue("leadId", value, { shouldDirty: true });
                  if (matched) {
                    form.setValue("customerId", matched.customerId || undefined, {
                      shouldDirty: true,
                    });
                    form.setValue("customerCompany", matched.company || matched.name, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    form.setValue("client", matched.name || matched.company || "", {
                      shouldDirty: true,
                    });
                    form.setValue("customerEmail", matched.email || "", {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    form.setValue("customerPhone", matched.phone || "", {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    if (!form.getValues("projects.0.name") && matched.serviceRequired) {
                      form.setValue("projects.0.name", matched.serviceRequired, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }
                    if (
                      typeof matched.valueAmount === "number" &&
                      matched.valueAmount > 0 &&
                      (!initialData || !(Number(form.getValues("projects.0.amount")) > 0))
                    ) {
                      form.setValue("projects.0.amount", matched.valueAmount, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }
                  }
                }}
              >
                <div className="relative flex items-center w-full group">
                  <FieldIcon iconName="user" />
                  <SelectTrigger className="w-full bg-background pl-9 font-normal">
                    <SelectValue
                      placeholder={isFetchingLeads ? "Loading leads…" : "Select a lead"}
                    />
                  </SelectTrigger>
                </div>
                <SelectContent>
                  {selectedLeadId && !leadOptions.some((l) => l.id === selectedLeadId) && (
                    <SelectItem value={selectedLeadId}>
                      {initialData?.leadName || initialData?.client || "Selected lead"}
                    </SelectItem>
                  )}
                  {leadOptions.map((l) => {
                    const primary = l.company || l.name;
                    const secondary =
                      l.company && l.name && l.company !== l.name
                        ? l.name
                        : l.email || l.serviceRequired || "";
                    return (
                      <SelectItem key={l.id} value={l.id}>
                        {primary}
                        {secondary ? ` — ${secondary}` : ""}
                      </SelectItem>
                    );
                  })}
                  {!isFetchingLeads && leadOptions.length === 0 && (
                    <SelectItem value="no-leads" disabled>
                      No matching leads
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  aria-label="Search leads"
                  placeholder="Search leads"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                  className="bg-background pl-8.5"
                />
              </div>
            </div>
          </div>

          <div>
            <FormInput
              name="customerCompany"
              label="Company / customer name"
              placeholder="Enter company or customer name"
              required
            />
          </div>
        </div>

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <FormInput name="quotationDate" label="Quotation date" type="date" required hideIcon />
          <FormInput name="validTill" label="Valid until (optional)" type="date" hideIcon />
        </div>

        {(showDealPicker || selectedDealId || initialData) && (
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                <BriefcaseBusiness className="size-4 text-muted-foreground" />
                {selectedDealId ? "Linked deal" : "Link to an existing deal (optional)"}
              </span>
              {!initialData && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    if (selectedDealId) {
                      onSelectDeal(undefined);
                      form.setValue("dealId", undefined);
                    }
                    setDealSearch("");
                    setShowDealPicker(false);
                  }}
                >
                  {selectedDealId ? "Unlink deal" : "Hide"}
                </Button>
              )}
            </div>
            <div className="grid items-start gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <FormField
                  control={form.control}
                  name="dealId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="sr-only">Related deal</FormLabel>
                      <Select
                        value={field.value ?? ""}
                        disabled={pending}
                        onValueChange={(value) => {
                          onSelectDeal(value);
                          field.onChange(value);
                        }}
                      >
                        <div className="relative flex items-center w-full group">
                          <FieldIcon iconName="deals" />
                          <FormControl>
                            <SelectTrigger
                              className="w-full bg-background pl-9 font-normal"
                              ref={field.ref}
                              onBlur={field.onBlur}
                            >
                              <SelectValue placeholder="Select an existing deal" />
                            </SelectTrigger>
                          </FormControl>
                        </div>
                        <SelectContent>
                          {selectedDealId && !selectedDeal && (
                            <SelectItem value={selectedDealId}>
                              {initialData?.dealName || "Selected deal"}
                            </SelectItem>
                          )}
                          {dealOptions.map((deal) => (
                            <SelectItem key={deal.id} value={deal.id}>
                              {deal.name}
                            </SelectItem>
                          ))}
                          {!selectedDealId && dealOptions.length === 0 && (
                            <SelectItem value="no-eligible-deals" disabled>
                              No deals found
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="sm:col-span-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    aria-label="Find deals by name"
                    placeholder="Find deals by name"
                    value={dealSearch}
                    onChange={(e) => setDealSearch(e.target.value)}
                    className="bg-background pl-8.5"
                  />
                </div>
              </div>
            </div>
            {(isFetchingDeals || isDealsError) && (
              <div className="mt-2 flex items-center gap-2 text-xs">
                {isFetchingDeals && (
                  <span
                    className="inline-flex items-center gap-1.5 text-muted-foreground"
                    role="status"
                  >
                    <Loader2 className="size-3 animate-spin" />
                    Loading deals…
                  </span>
                )}
                {isDealsError && (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="h-auto p-0"
                    onClick={() => refetchDeals()}
                  >
                    <RefreshCw aria-hidden="true" />
                    Retry loading deals
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
