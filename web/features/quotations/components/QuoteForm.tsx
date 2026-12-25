"use client";

import { QuoteFormSkeleton } from "@/shared/components/skeletons";

import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  Calculator,
  Eye,
  FileText,
  FolderKanban,
  Layers,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm, useFormContext, useWatch, type FieldPath } from "react-hook-form";
import type { z } from "zod";
import { useAuth } from "@/features/auth/components/auth-provider";
import { FieldIcon, FormInput, FormTextarea } from "@/shared/components/form-fields";
import { UnsavedWarning } from "@/shared/components/unsaved-warning";
import {
  INDUSTRY_OPTIONS,
  OTHER_INDUSTRY_OPTION,
  isPresetIndustry,
} from "@/shared/constants/industries";
import { useCreateQuotation, useCustomers, useQuotationDeals, useUpdateQuotation } from "@/shared/hooks/use-crm";
import { useQuotationSettings } from "@/shared/hooks/crm/use-quotation-settings";
import { useDirtyForm } from "@/shared/hooks/use-dirty-form";
import { useUnsavedChangesGuard } from "@/shared/hooks/use-unsaved-changes-guard";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { cn } from "@/shared/lib/utils";
import type { QuotationType } from "@/shared/types/quotation";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import {
  formatQuotationMoney,
  normalizeQuotationStructure,
  quotationFormSchema,
  quotationProjectTotals,
} from "@/shared/validations/quotation";
import { QuotationDocument } from "./QuotationDocument";

type QuoteValues = z.infer<typeof quotationFormSchema>;
const currency = "INR";
const quotationSteps = [
  {
    headingId: "quotation-info",
    fields: ["customerId", "customerCompany", "client", "customerEmail", "customerPhone", "industry", "quotationDate", "validTill", "dealId"],
  },
  { headingId: "projects-heading", fields: ["projectTitle", "projectDescription", "projects"] },
  { headingId: "common-scope-heading", fields: ["commonScope"] },
] as const satisfies readonly { headingId: string; fields: readonly FieldPath<QuoteValues>[] }[];
const lastStep = quotationSteps.length - 1;
const resolveQuotation = zodResolver(quotationFormSchema);

const createId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const makeService = () => ({ id: createId(), name: "", description: "" });
const makeProject = () => ({
  id: createId(),
  name: "",
  description: "",
  amount: 0,
  services: [makeService()],
  dealId: null as string | null,
  dealStage: null as string | null,
});
const makeScopeItem = () => ({ id: createId(), title: "", description: "" });
const makeScopeSection = () => ({ id: createId(), title: "", items: [makeScopeItem()] });

const makeDefaultScopeSection = () => ({
  id: createId(),
  title: "Delivery & handover",
  items: [
    {
      id: createId(),
      title: "Deliverables",
      description: "The services and deliverables listed in each project apply to that project.",
    },
    {
      id: createId(),
      title: "Handover",
      description: "Handover covers the final deliverables agreed for each project.",
    },
    {
      id: createId(),
      title: "Scope changes",
      description: "Requests beyond the agreed scope are reviewed and quoted separately.",
    },
  ],
});

const LOCKED_STAGES = new Set(["WON", "LOST"]);

export function QuoteForm({ initialData, dealId }: { initialData?: QuotationType; dealId?: string }) {
  const router = useRouter();
  const { hasPermission, isHydrated, isInitializing } = useAuth();
  const create = useCreateQuotation();
  const update = useUpdateQuotation();
  const { data: quotationSettings } = useQuotationSettings(!initialData);
  const draftBranding = useMemo<QuotationType["branding"] | undefined>(() => {
    if (!quotationSettings) return undefined;
    if (quotationSettings.branding) return quotationSettings.branding;
    const { theme, workspaceName, workspaceLogo } = quotationSettings;
    return {
      name: workspaceName,
      logo: theme.logo ?? workspaceLogo,
      accent: theme.accentColor,
      filenamePrefix: "",
      template: theme.template,
      showQuoteNumber: theme.showQuoteNumber,
      showCompanyLogo: theme.showCompanyLogo,
      showCompanyAddress: theme.showCompanyAddress,
      showGSTIN: theme.showGSTIN,
      showAuthorizedSignatory: theme.showAuthorizedSignatory,
      showPageNumber: theme.showPageNumber,
      showGeneratedDate: theme.showGeneratedDate,
    };
  }, [quotationSettings]);
  const [search, setSearch] = useState("");
  const [showDealPicker, setShowDealPicker] = useState(Boolean(dealId || initialData?.dealId));
  const [customerMode, setCustomerMode] = useState<"new" | "existing">(
    initialData?.customerId ? "existing" : "new"
  );
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerSelectionVersion, setCustomerSelectionVersion] = useState(0);
  const deferredSearch = useDeferredValue(search);
  const deferredCustomerSearch = useDeferredValue(customerSearch);
  const [action, setAction] = useState<"save" | "preview">("save");
  const [step, setStep] = useState(0);
  const [preview, setPreview] = useState<QuotationType | null>(null);
  const formElement = useRef<HTMLFormElement>(null);
  const focusStep = useRef(false);
  const submitting = useRef(false);
  const appliedDeal = useRef<string | undefined>(initialData?.dealId ?? undefined);

  const [defaultValues] = useState<QuoteValues>(() => {
    if (initialData) {
      const normalized = normalizeQuotationStructure(initialData);
      const projects = normalized.projects.length
        ? normalized.projects.map((p) => ({
            id: p.id || createId(),
            name: p.name || "",
            description: p.description || "",
            amount: Number(p.amount) || 0,
            services: p.services.length
              ? p.services.map((s) => ({
                  id: s.id || createId(),
                  name: s.name || "",
                  description: s.description || "",
                }))
              : [makeService()],
            dealId: p.dealId ?? null,
            dealStage: p.dealStage ?? null,
          }))
        : [makeProject()];

      return {
        dealId: initialData.dealId ?? dealId ?? undefined,
        customerId: initialData.customerId ?? undefined,
        customerEmail: initialData.customerEmail ?? "",
        customerPhone: initialData.customerPhone ?? "",
        industry: initialData.industry ?? "",
        customerCompany: initialData.customerCompany || initialData.client || "",
        client: initialData.client ?? "",
        projectTitle: initialData.projectTitle || (projects.length === 1 ? projects[0].name : ""),
        projectDescription: initialData.projectDescription ?? "",
        quotationDate: initialData.quotationDate ?? format(new Date(), "yyyy-MM-dd"),
        validTill: initialData.validTillValue?.slice(0, 10) ?? "",
        projects,
        commonScope: {
          enabled: Boolean(normalized.commonScope.enabled),
          sections: normalized.commonScope.sections.length
            ? normalized.commonScope.sections.map((section) => ({
                id: section.id || createId(),
                title: section.title || "",
                items: section.items.length
                  ? section.items.map((item) => ({
                      id: item.id || createId(),
                      title: item.title || "",
                      description: item.description || "",
                    }))
                  : [makeScopeItem()],
              }))
            : [],
        },
        discount: initialData.discount ?? 0,
        tax: initialData.tax ?? 0,
      };
    }

    return {
      dealId: dealId ?? undefined,
      customerId: undefined,
      customerEmail: "",
      customerPhone: "",
      industry: "",
      customerCompany: "",
      client: "",
      projectTitle: "",
      projectDescription: "",
      quotationDate: format(new Date(), "yyyy-MM-dd"),
      validTill: "",
      projects: [makeProject()],
      commonScope: { enabled: true, sections: [makeDefaultScopeSection()] },
      discount: 0,
      tax: 0,
    };
  });

  const form = useForm<QuoteValues>({
    resolver: (values, context, options) => resolveQuotation(
      values.commonScope.enabled ? values : { ...values, commonScope: { enabled: false, sections: [] } },
      context,
      options
    ),
    defaultValues,
  });
  function goToStep(nextStep: number) {
    if (step === nextStep) return;
    focusStep.current = true;
    setStep(nextStep);
  }

  useEffect(() => {
    if (!focusStep.current) return;
    focusStep.current = false;
    const heading = formElement.current?.querySelector<HTMLElement>(`#${quotationSteps[step].headingId}`);
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }, [step]);
  const { isDirty, resetDirty } = useDirtyForm(form, defaultValues);
  const {
    fields: projectFields,
    append: appendProject,
    remove: removeProject,
  } = useFieldArray({ control: form.control, name: "projects" });

  const {
    fields: scopeSectionFields,
    append: appendScopeSection,
    remove: removeScopeSection,
  } = useFieldArray({ control: form.control, name: "commonScope.sections" });

  const selectedDealId = useWatch({ control: form.control, name: "dealId" });
  const selectedCustomerId = useWatch({ control: form.control, name: "customerId" });
  const watchedProjectsRaw = useWatch({ control: form.control, name: "projects" });
  const watchedProjects = useMemo(() => watchedProjectsRaw ?? [], [watchedProjectsRaw]);
  const watchedScopeEnabled = useWatch({ control: form.control, name: "commonScope.enabled" });
  const discount = useWatch({ control: form.control, name: "discount" }) ?? 0;
  const tax = useWatch({ control: form.control, name: "tax" }) ?? 0;

  const isMultiProject = projectFields.length > 1;

  const { data: customerData, isFetching: isFetchingCustomers } = useCustomers(
    { limit: 50, search: deferredCustomerSearch || undefined },
    { enabled: customerMode === "existing" || Boolean(selectedCustomerId) }
  );
  const customerOptions = customerData?.customers ?? [];

  const { data: options = [], isError, isFetching, refetch } = useQuotationDeals(
    deferredSearch,
    selectedDealId,
    Boolean(initialData),
    showDealPicker || Boolean(selectedDealId)
  );
  const selectedDeal = options.find((deal) => deal.id === selectedDealId);

  useEffect(() => {
    if (!selectedDeal || appliedDeal.current === selectedDealId) return;
    appliedDeal.current = selectedDealId;
    if (!form.getValues("customerCompany")) {
      form.setValue("customerCompany", selectedDeal.client, { shouldValidate: true });
    }
    if (!form.getValues("client")) form.setValue("client", selectedDeal.client);
    if (!form.getValues("projects.0.name")) {
      form.setValue("projects.0.name", selectedDeal.name, { shouldValidate: true });
    }
  }, [form, selectedDealId, selectedDeal]);

  const { subtotal, discount: discountPaise, tax: taxPaise, total, allocations } = useMemo(
    () =>
      quotationProjectTotals(
        watchedProjects.map((p, i) => ({
          id: p?.id ?? String(i),
          amount: Number(p?.amount) || 0,
        })),
        Number(discount) || 0,
        Number(tax) || 0
      ),
    [watchedProjects, discount, tax]
  );

  const pending = form.formState.isSubmitting || create.isPending || update.isPending;
  const unsavedGuard = useUnsavedChangesGuard({ isDirty: isDirty && !pending });
  const permitted = initialData
    ? hasPermission(PERMISSIONS.QUOTATIONS_UPDATE) || hasPermission(PERMISSIONS.QUOTATIONS_UPDATE_ASSIGNED)
    : hasPermission(PERMISSIONS.QUOTATIONS_CREATE);

  function openPreview() {
    const data = form.getValues();
    setPreview({
      ...data,
      id: initialData?.id ?? "draft-preview",
      quoteId: initialData?.quoteId,
      status: initialData?.status ?? "DRAFT",
      revisionNumber: initialData?.revisionNumber,
      amount: formatQuotationMoney(total, currency),
      amountValue: Number(total) / 100,
      client: data.client?.trim() || data.customerCompany.trim(),
      projectTitle: data.projectTitle?.trim(),
      projects: data.projects.map((project) => ({
        ...project,
        name: project.name.trim(),
        services: project.services.filter((service) => service.name.trim() || service.description?.trim()),
      })),
      validTill: data.validTill,
      validTillValue: data.validTill || null,
      currency,
      branding: initialData?.branding ?? draftBranding,
    });
  }

  async function save(data: QuoteValues, destination: "save" | "preview") {
    if (submitting.current) return;
    submitting.current = true;
    setAction(destination);
    try {
      const effectiveTitle =
        data.projects.length === 1
          ? data.projects[0].name.trim()
          : (data.projectTitle?.trim() || data.projects[0].name.trim());

      const payload = {
        ...data,
        projectTitle: effectiveTitle,
        projectDescription: data.projectDescription?.trim() || "",
        client: data.client?.trim() || data.customerCompany.trim(),
        customerCompany: data.customerCompany.trim(),
        customerEmail: data.customerEmail?.trim() || undefined,
        customerPhone: data.customerPhone?.trim() || null,
        industry: data.industry?.trim() || null,
        customerId: data.customerId || undefined,
        validTill: data.validTill || null,
        commonScope: data.commonScope.enabled
          ? data.commonScope
          : { enabled: false, sections: [] },
      };

      if (initialData && payload.dealId === initialData.dealId) delete payload.dealId;

      const result = initialData
        ? await update.mutateAsync({ id: initialData.id, data: payload })
        : await create.mutateAsync({ ...payload, status: "DRAFT" });

      form.reset(data);
      resetDirty(data);
      unsavedGuard.allowNavigation();
      router.replace(destination === "preview" ? `/quotations/${result.id}/pdf` : `/quotations/${result.id}`);
    } catch {
      // Mutation hook displays error toast and form retains all entered values.
    } finally {
      submitting.current = false;
    }
  }

  if (!isHydrated || isInitializing) {
    return <QuoteFormSkeleton editing={Boolean(initialData)} />;
  }
  if (!permitted) {
    return (
      <div className="rounded-xl border border-destructive/25 bg-destructive/5 p-6 text-sm text-destructive" role="alert">
        You do not have permission to save this quotation.
      </div>
    );
  }

  const projectCountLabel = `${projectFields.length} ${projectFields.length === 1 ? "project" : "projects"}`;

  return (
    <Form {...form}>
      <form
        ref={formElement}
        noValidate
        className="flex flex-1 flex-col"
        onSubmit={(event) => {
          if (step < lastStep) {
            event.preventDefault();
            void form.trigger([...quotationSteps[step].fields], { shouldFocus: true }).then((valid) => {
              if (valid) goToStep(step + 1);
            });
            return;
          }
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          const destination = submitter?.getAttribute("value") === "preview" ? "preview" : "save";
          void form.handleSubmit((data) => save(data, destination), (errors) => {
            const errorStep = quotationSteps.findIndex(({ fields }) => fields.some((field) => errors[field]));
            if (errorStep >= 0) goToStep(errorStep);
          })(event);
        }}
      >
        <fieldset disabled={pending} className="grid flex-1 min-w-0 items-start gap-5 pb-5 xl:grid-cols-12">
          <div className="min-w-0 space-y-5 xl:col-span-8">
            {/* A. Quotation Information */}
            <section hidden={step !== 0} className="rounded-xl border border-border bg-card shadow-xs" aria-labelledby="quotation-info">
              <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
                    <FileText className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="quotation-info" tabIndex={-1} className="scroll-mt-8 text-sm font-semibold text-foreground sm:text-base">
                      Quotation information
                    </h2>
                    <p className="text-xs text-muted-foreground truncate">
                      Customer details, quotation date, and optional validity.
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="hidden shrink-0 border-border bg-muted/40 text-muted-foreground font-mono text-[11px] sm:inline-flex">
                  {initialData?.quoteId ?? "AUTO-NUMBER"}
                </Badge>
              </div>

              <div className="space-y-4 p-4 sm:p-6">
                {/* Customer Selection or Inline Creation */}
                <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <UserCheck className="size-3.5 text-muted-foreground" />
                      Customer
                    </span>
                    <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setCustomerMode("existing")}
                        className={cn(
                          "cursor-pointer rounded-sm px-2.5 py-1 font-medium transition-colors",
                          customerMode === "existing"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Existing customer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerMode("new");
                          form.setValue("customerId", undefined, { shouldDirty: true });
                        }}
                        className={cn(
                          "cursor-pointer rounded-sm px-2.5 py-1 font-medium transition-colors",
                          customerMode === "new"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        New customer
                      </button>
                    </div>
                  </div>

                  {customerMode === "existing" && (
                    <div className="grid gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-7">
                        <Select
                          value={selectedCustomerId ?? ""}
                          onValueChange={(value) => {
                            const matched = customerOptions.find((c) => c.id === value);
                            form.setValue("customerId", value, { shouldDirty: true });
                            if (matched) {
                              form.setValue("customerCompany", matched.company || matched.name, { shouldValidate: true, shouldDirty: true });
                              form.setValue("client", matched.name || matched.company, { shouldDirty: true });
                              form.setValue("customerEmail", matched.email || "", { shouldValidate: true, shouldDirty: true });
                              form.setValue("customerPhone", matched.phone || "", { shouldValidate: true, shouldDirty: true });
                              form.setValue("industry", matched.industry || "", { shouldValidate: true, shouldDirty: true });
                              setCustomerSelectionVersion((v) => v + 1);
                            }
                          }}
                        >
                          <div className="relative flex items-center w-full group">
                            <FieldIcon iconName="user" />
                            <SelectTrigger className="w-full bg-background pl-9">
                              <SelectValue placeholder={isFetchingCustomers ? "Loading customers…" : "Select existing customer"} />
                            </SelectTrigger>
                          </div>
                          <SelectContent>
                            {customerOptions.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.company || c.name}
                                {c.email ? ` (${c.email})` : ""}
                              </SelectItem>
                            ))}
                            {!isFetchingCustomers && customerOptions.length === 0 && (
                              <SelectItem value="no-customers" disabled>
                                No matching customers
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
                            aria-label="Search customers"
                            placeholder="Search customers"
                            value={customerSearch}
                            onChange={(e) => setCustomerSearch(e.target.value)}
                            className="bg-background pl-8.5"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid items-start gap-3 sm:grid-cols-2">
                    <FormInput
                      name="customerCompany"
                      label="Company / customer name"
                      placeholder="Enter company or customer name"
                      required
                    />
                    <FormInput
                      name="client"
                      label="Contact person (optional)"
                      placeholder="Enter contact name"
                    />
                    <FormInput
                      name="customerEmail"
                      label="Customer email (optional)"
                      type="email"
                      placeholder="Enter email address"
                      className="sm:col-span-2"
                    />
                    <FormInput
                      name="customerPhone"
                      label="Phone number (optional)"
                      type="tel"
                      placeholder="Enter phone number"
                    />
                    <IndustryField key={customerSelectionVersion} />
                    <p className="text-[11px] text-muted-foreground sm:col-span-2">
                      Phone number and industry are saved for internal CRM use only and will not appear on the quotation.
                    </p>
                  </div>
                </div>

                <div className="grid items-start gap-4 sm:grid-cols-2">
                  <FormInput name="quotationDate" label="Quotation date" type="date" required hideIcon />
                  <FormInput name="validTill" label="Valid until (optional)" type="date" hideIcon />
                </div>

                {!showDealPicker && !selectedDealId && !initialData ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs">
                    <span className="text-muted-foreground">
                      {isMultiProject
                        ? `One Customer and ${projectFields.length} linked Deals (PROPOSAL) will be created automatically.`
                        : "One Customer and one linked Deal (PROPOSAL) will be created automatically."}
                    </span>
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      className="h-auto p-0 text-xs"
                      onClick={() => setShowDealPicker(true)}
                    >
                      Link existing deal
                    </Button>
                  </div>
                ) : (
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <BriefcaseBusiness className="size-3.5 text-muted-foreground" />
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
                              appliedDeal.current = undefined;
                              form.setValue("dealId", undefined);
                            }
                            setSearch("");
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
                                  appliedDeal.current = value;
                                  field.onChange(value);
                                }}
                              >
                                <div className="relative flex items-center w-full group">
                                  <FieldIcon iconName="deals" />
                                  <FormControl>
                                    <SelectTrigger className="w-full bg-background pl-9" ref={field.ref} onBlur={field.onBlur}>
                                      <SelectValue placeholder="Select an existing deal" />
                                    </SelectTrigger>
                                  </FormControl>
                                </div>
                                <SelectContent>
                                  {selectedDealId && !selectedDeal && (
                                    <SelectItem value={selectedDealId}>{initialData?.dealName || "Selected deal"}</SelectItem>
                                  )}
                                  {options.map((deal) => (
                                    <SelectItem key={deal.id} value={deal.id}>{deal.name}</SelectItem>
                                  ))}
                                  {!selectedDealId && options.length === 0 && (
                                    <SelectItem value="no-eligible-deals" disabled>No deals found</SelectItem>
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
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="bg-background pl-8.5"
                          />
                        </div>
                      </div>
                    </div>
                    {(isFetching || isError) && (
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        {isFetching && (
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground" role="status">
                            <Loader2 className="size-3 animate-spin" />
                            Loading deals…
                          </span>
                        )}
                        {isError && (
                          <Button type="button" variant="link" size="xs" className="h-auto p-0" onClick={() => refetch()}>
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

            {/* B. Projects & Services */}
            <section hidden={step !== 1} className="rounded-xl border border-border bg-card shadow-xs" aria-labelledby="projects-heading">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
                    <FolderKanban className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 id="projects-heading" tabIndex={-1} className="scroll-mt-8 text-sm font-semibold text-foreground sm:text-base">
                        {isMultiProject ? "Projects & services" : "Project & services"}
                      </h2>
                      {isMultiProject && (
                        <Badge variant="secondary" className="h-5 px-2 text-[10px] font-semibold tabular-nums">
                          {projectCountLabel}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      Enter pricing at the project level and list deliverables cleanly.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 p-4 sm:p-6">
                {isMultiProject && (
                  <div className="space-y-4">
                    <FormInput
                      name="projectTitle"
                      label="Quotation title"
                      placeholder="Enter quotation title"
                      required
                    />
                    <FormTextarea
                      name="projectDescription"
                      label="Quotation description (optional)"
                      placeholder="Brief overview covering the included projects"
                    />
                  </div>
                )}
                {projectFields.map((projectField, projectIndex) => {
                  const stage = watchedProjects[projectIndex]?.dealStage;
                  const isLocked = Boolean(stage && LOCKED_STAGES.has(stage));
                  return (
                    <ProjectEditorBlock
                      key={projectField.id}
                      index={projectIndex}
                      isMultiProject={isMultiProject}
                      isLocked={isLocked}
                      dealStage={stage ?? undefined}
                      canRemove={projectFields.length > 1 && !isLocked}
                      onRemove={() => removeProject(projectIndex)}
                    />
                  );
                })}
                {(form.formState.errors.projects?.message || form.formState.errors.projects?.root?.message) && (
                  <p role="alert" className="text-sm text-destructive">
                    {form.formState.errors.projects.message || form.formState.errors.projects.root?.message}
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full border-dashed border-border bg-muted/15 text-foreground hover:border-foreground/30 hover:bg-muted/40"
                  disabled={projectFields.length >= 25}
                  onClick={() => appendProject(makeProject())}
                >
                  <Plus className="size-3.5" />
                  Add project
                </Button>
              </div>
            </section>

            {/* C. Additional Scope / Common Scope */}
            <section hidden={step !== 2} className="rounded-xl border border-border bg-card shadow-xs" aria-labelledby="common-scope-heading">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
                    <Layers className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="common-scope-heading" tabIndex={-1} className="scroll-mt-8 text-sm font-semibold text-foreground sm:text-base">
                      Additional Scope
                    </h2>
                    <p className="text-xs text-muted-foreground truncate">
                      {isMultiProject
                        ? "Applies to all included projects."
                        : "Shared delivery and handover details."}
                    </p>
                  </div>
                </div>
                <FormField
                  control={form.control}
                  name="commonScope.enabled"
                  render={({ field }) => (
                    <FormItem className="flex items-center gap-2 space-y-0">
                      <FormLabel className="text-xs font-medium text-muted-foreground cursor-pointer">
                        {field.value ? "Included" : "Excluded"}
                      </FormLabel>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={(checked) => {
                            field.onChange(checked);
                            if (checked && scopeSectionFields.length === 0) {
                              appendScopeSection(makeDefaultScopeSection());
                            }
                          }}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              {watchedScopeEnabled && (
                <div className="space-y-4 p-4 sm:p-6">
                  {scopeSectionFields.map((sectionField, sectionIndex) => (
                    <ScopeSectionBlock
                      key={sectionField.id}
                      sectionIndex={sectionIndex}
                      onRemove={() => removeScopeSection(sectionIndex)}
                    />
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full border-dashed border-border bg-muted/15 text-foreground hover:border-foreground/30 hover:bg-muted/40"
                    disabled={scopeSectionFields.length >= 30}
                    onClick={() => appendScopeSection(makeScopeSection())}
                  >
                    <Plus className="size-3.5" />
                    Add section
                  </Button>
                </div>
              )}
            </section>
          </div>

          {/* D. Pricing Summary */}
          <aside className="xl:col-span-4 xl:sticky xl:top-5">
            <section className="rounded-xl border border-border bg-card shadow-xs" aria-labelledby="pricing">
              <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
                    <Calculator className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="pricing" tabIndex={-1} className="text-sm font-semibold text-foreground sm:text-base">
                      Pricing summary
                    </h2>
                    <p className="text-xs text-muted-foreground">Live calculation</p>
                  </div>
                </div>
                <Badge variant="outline" className="border-border bg-muted/40 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {currency}
                </Badge>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/30 px-3 py-2.5 text-sm">
                  <span className="text-muted-foreground">
                    Subtotal ({projectCountLabel})
                  </span>
                  <span className="font-medium tabular-nums text-foreground">
                    {formatQuotationMoney(subtotal, currency)}
                  </span>
                </div>

                <div className="space-y-3.5">
                  <MoneyField name="discount" label="Discount (INR, optional)" prefix="₹" />
                  <MoneyField name="tax" label="GST / tax (INR, optional)" prefix="₹" />
                </div>

                {isMultiProject && (discountPaise > BigInt(0) || taxPaise > BigInt(0)) && (
                  <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-3 text-xs">
                    <p className="font-medium text-muted-foreground">Allocated project values</p>
                    {allocations.map((alloc, i) => (
                      <div key={alloc.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-foreground">
                          {watchedProjects[i]?.name?.trim() || `Project ${i + 1}`}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums text-foreground">
                          {formatQuotationMoney(alloc.finalPaise, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl border border-primary/20 bg-primary/10 p-4 sm:p-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-widest text-primary">
                        Total Investment
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-0.5 text-[10px] font-semibold text-primary ring-1 ring-primary/15">
                        <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                        {taxPaise > BigInt(0) && discountPaise > BigInt(0)
                          ? "Net Total"
                          : taxPaise > BigInt(0)
                            ? "Incl. GST"
                            : discountPaise > BigInt(0)
                              ? "Discounted"
                              : "Ready"}
                      </span>
                    </div>

                    <output className="flex items-baseline gap-0.5 tabular-nums" aria-live="polite">
                      {(() => {
                        const formatted = formatQuotationMoney(total, currency);
                        const dotIndex = formatted.lastIndexOf(".");
                        if (dotIndex === -1) {
                          return (
                            <span className="text-3xl font-bold tracking-tight text-primary">
                              {formatted}
                            </span>
                          );
                        }
                        return (
                          <>
                            <span className="text-3xl font-bold tracking-tight text-primary">
                              {formatted.slice(0, dotIndex)}
                            </span>
                            <span className="text-lg font-semibold text-primary/60">
                              {formatted.slice(dotIndex)}
                            </span>
                          </>
                        );
                      })()}
                    </output>

                    <div className="flex items-center justify-between gap-3 border-t border-primary/15 pt-2.5 text-[11px] text-primary/75">
                      <span className="truncate tabular-nums">
                        {projectCountLabel}
                        {discountPaise > BigInt(0)
                          ? ` · −${formatQuotationMoney(discountPaise, currency)}`
                          : ""}
                        {taxPaise > BigInt(0)
                          ? ` · +${formatQuotationMoney(taxPaise, currency)} tax`
                          : ""}
                      </span>
                      <span className="shrink-0 font-mono font-semibold uppercase tracking-wider text-primary">
                        {currency}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </aside>
        </fieldset>

        {/* Sticky action bar */}
        <div className="sticky bottom-20 md:bottom-6 z-30 mt-auto rounded-xl border border-border bg-card/95 px-4 py-3 shadow-elevated backdrop-blur-md supports-[backdrop-filter]:bg-card/90 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="hidden items-center gap-3 text-xs sm:flex">
              <div className="flex items-center gap-2">
                <span
                  className={cn("size-2 rounded-full", isDirty ? "bg-warning" : "bg-primary/60")}
                  aria-hidden="true"
                />
                <span className="text-muted-foreground">
                  {isDirty ? "Unsaved changes" : initialData ? `Editing ${initialData.quoteId}` : "Draft"}
                </span>
              </div>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <span className="text-muted-foreground tabular-nums">{projectCountLabel}</span>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <span className="font-semibold text-foreground tabular-nums">
                Total {formatQuotationMoney(total, currency)}
              </span>
            </div>

            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              <Button asChild variant="ghost" size="default">
                <Link href={initialData ? `/quotations/${initialData.id}` : "/quotations"}><X aria-hidden="true" />Cancel</Link>
              </Button>
              {step > 0 && (
                <Button type="button" variant="outline" disabled={pending || form.formState.isValidating} onClick={() => goToStep(step - 1)}>
                  <ArrowLeft aria-hidden="true" />
                  Back
                </Button>
              )}
              {step < lastStep ? (
                <Button type="submit" disabled={form.formState.isValidating}>
                  Next
                  <ArrowRight aria-hidden="true" />
                </Button>
              ) : (
                <>
                  <Button type="submit" value="save" variant="outline" disabled={pending}>
                    {pending && action === "save" ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        Saving…
                      </>
                    ) : (
                      <>
                        <Save className="size-3.5" />
                        {initialData && initialData.status !== "DRAFT" ? "Save changes" : "Save as draft"}
                      </>
                    )}
                  </Button>
                  {initialData && <Button type="submit" value="preview" disabled={pending}>
                    {pending && action === "preview" ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        Saving preview…
                      </>
                    ) : (
                      <>
                        <Eye className="size-3.5" />
                        Preview quotation
                      </>
                    )}
                  </Button>}
                </>
              )}
              {(!initialData || step < lastStep) && (
                <Dialog
                  open={Boolean(preview)}
                  onOpenChange={(open) => {
                    if (open) openPreview();
                    else setPreview(null);
                  }}
                >
                  <DialogTrigger asChild>
                    <Button type="button" variant="outline" disabled={pending}>
                      <Eye aria-hidden="true" />
                      Preview quotation
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden p-0 sm:max-w-4xl">
                    <DialogHeader className="border-b px-5 py-4 pr-12">
                      <DialogTitle>Quotation preview</DialogTitle>
                      <DialogDescription>
                        {initialData
                          ? isDirty
                            ? `Live preview with unsaved changes for ${initialData.quoteId ?? "quotation"}`
                            : `Live preview of ${initialData.quoteId ?? "quotation"}`
                          : "Unsaved draft"}
                      </DialogDescription>
                    </DialogHeader>
                    <div className="overflow-y-auto bg-muted/30 px-3 pb-5 sm:px-5">
                      {preview && (
                        <QuotationDocument
                          quotation={{
                            ...preview,
                            branding: preview.branding ?? draftBranding,
                          }}
                        />
                      )}
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </div>
        </div>
      </form>
      <UnsavedWarning
        open={unsavedGuard.isOpen}
        onOpenChange={(open) => {
          if (!open) unsavedGuard.cancelLeave();
        }}
        onConfirm={unsavedGuard.confirmLeave}
        onCancel={unsavedGuard.cancelLeave}
      />
    </Form>
  );
}

function ProjectEditorBlock({
  index,
  isMultiProject,
  isLocked,
  dealStage,
  canRemove,
  onRemove,
}: {
  index: number;
  isMultiProject: boolean;
  isLocked: boolean;
  dealStage?: string;
  canRemove: boolean;
  onRemove: () => void;
}) {
  const { control } = useFormContext<QuoteValues>();
  const {
    fields: serviceFields,
    append: appendService,
    remove: removeService,
  } = useFieldArray({ control, name: `projects.${index}.services` });

  return (
    <fieldset
      disabled={isLocked}
      className={cn(
        "min-w-0 space-y-4 rounded-xl bg-muted/10 p-4",
        isLocked && "opacity-80"
      )}
    >
      {(isMultiProject || dealStage) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <div className="flex items-center gap-2">
            {isMultiProject && (
              <span className="inline-flex h-5 items-center rounded-md border border-border bg-background px-1.5 font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
            )}
            <span className="text-xs font-semibold text-foreground">
              {isMultiProject ? `Project ${index + 1}` : "Project"}
            </span>
            {dealStage && (
              <Badge variant={isLocked ? "secondary" : "outline"} className="h-5 gap-1 px-2 text-[10px]">
                {isLocked && <Lock className="size-2.5" />}
                {dealStage}
              </Badge>
            )}
          </div>
          {canRemove && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={onRemove}
            >
              <Trash2 className="size-3.5" />
              Remove project
            </Button>
          )}
        </div>
      )}

      <div className="grid items-start gap-3 sm:grid-cols-12">
        <FormInput
          name={`projects.${index}.name`}
          label="Project name"
          placeholder="Enter project name"
          required
          className="sm:col-span-8"
        />
        <div className="sm:col-span-4">
          <MoneyField
            name={`projects.${index}.amount`}
            label="Project total (INR)"
            prefix="₹"
            required
          />
        </div>
        <FormTextarea
          name={`projects.${index}.description`}
          label="Project description (optional)"
          placeholder="Describe the project"
          className="sm:col-span-12 min-h-16"
        />
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-foreground">Services &amp; deliverables</p>
          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
            {serviceFields.length} {serviceFields.length === 1 ? "service" : "services"}
          </span>
        </div>

        <div className="space-y-2.5">
          {serviceFields.map((serviceField, serviceIndex) => (
            <div
              key={serviceField.id}
              className="grid items-start gap-2.5 rounded-lg border border-border/70 bg-background p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-4">
                <FormField
                  control={control}
                  name={`projects.${index}.services.${serviceIndex}.name`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] text-muted-foreground" required>
                        Service name
                      </FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="Enter service name"
                          className="bg-background"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="sm:col-span-7">
                <FormField
                  control={control}
                  name={`projects.${index}.services.${serviceIndex}.description`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] text-muted-foreground">
                        Service description
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          rows={2}
                          placeholder="Describe the service"
                          className="min-h-9 resize-y bg-background"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="flex items-end justify-end sm:col-span-1 sm:pt-5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  disabled={isLocked || serviceFields.length === 1}
                  aria-label={`Remove service ${serviceIndex + 1}`}
                  title="Remove service"
                  onClick={() => removeService(serviceIndex)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full border-dashed text-muted-foreground hover:border-foreground/30 hover:bg-muted/40 hover:text-foreground"
          disabled={isLocked || serviceFields.length >= 100}
          onClick={() => appendService(makeService())}
        >
          <Plus className="size-3.5" />
          Add service
        </Button>
      </div>
    </fieldset>
  );
}

function ScopeSectionBlock({
  sectionIndex,
  onRemove,
}: {
  sectionIndex: number;
  onRemove: () => void;
}) {
  const { control } = useFormContext<QuoteValues>();
  const {
    fields: itemFields,
    append: appendItem,
    remove: removeItem,
  } = useFieldArray({ control, name: `commonScope.sections.${sectionIndex}.items` });

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-muted/10 p-4">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <FormField
            control={control}
            name={`commonScope.sections.${sectionIndex}.title`}
            render={({ field }) => (
              <FormItem>
                <FormLabel required>Section title</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="Enter section title"
                    className="bg-background"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive shrink-0"
          aria-label={`Remove section ${sectionIndex + 1}`}
          onClick={onRemove}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>

      <div className="space-y-2">
        {itemFields.map((itemField, itemIndex) => (
          <div
            key={itemField.id}
            className="grid items-start gap-2.5 rounded-lg border border-border/70 bg-background p-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <FormField
                control={control}
                name={`commonScope.sections.${sectionIndex}.items.${itemIndex}.title`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] text-muted-foreground" required>
                      Item title
                    </FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Enter item title"
                        className="bg-background"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="sm:col-span-7">
              <FormField
                control={control}
                name={`commonScope.sections.${sectionIndex}.items.${itemIndex}.description`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] text-muted-foreground">
                      Description
                    </FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        rows={2}
                        placeholder="Describe the scope item"
                        className="min-h-9 resize-y bg-background"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex items-end justify-end sm:col-span-1 sm:pt-5">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                disabled={itemFields.length === 1}
                aria-label={`Remove scope item ${itemIndex + 1}`}
                onClick={() => removeItem(itemIndex)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full border-dashed text-muted-foreground hover:border-foreground/30 hover:bg-muted/40 hover:text-foreground"
        disabled={itemFields.length >= 50}
        onClick={() => appendItem(makeScopeItem())}
      >
        <Plus className="size-3.5" />
        Add item
      </Button>
    </div>
  );
}

function IndustryField() {
  const { control, setValue } = useFormContext<QuoteValues>();
  const industryValue = useWatch({ control, name: "industry" }) ?? "";
  const [manualOther, setManualOther] = useState(false);

  const trimmedIndustry = industryValue.trim();
  const isCustomValue = Boolean(trimmedIndustry) && !isPresetIndustry(trimmedIndustry);
  const isCustom = manualOther || isCustomValue;

  const selectValue = isCustom
    ? OTHER_INDUSTRY_OPTION
    : isPresetIndustry(trimmedIndustry)
      ? trimmedIndustry
      : "";

  return (
    <FormField
      control={control}
      name="industry"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Industry (optional)</FormLabel>
          <Select
            value={selectValue}
            onValueChange={(next) => {
              if (next === OTHER_INDUSTRY_OPTION) {
                setManualOther(true);
                if (isPresetIndustry(field.value)) {
                  setValue("industry", "", { shouldDirty: true, shouldValidate: true });
                }
              } else {
                setManualOther(false);
                field.onChange(next);
              }
            }}
          >
            <div className="relative flex items-center w-full group">
              <FieldIcon iconName="industry" />
              <FormControl>
                <SelectTrigger
                  className="w-full bg-background pl-9"
                  ref={field.ref}
                  onBlur={field.onBlur}
                >
                  <SelectValue placeholder="Select industry" />
                </SelectTrigger>
              </FormControl>
            </div>
            <SelectContent className="max-h-72">
              {INDUSTRY_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isCustom && (
            <div className="mt-2">
              <Input
                value={field.value ?? ""}
                onChange={(event) => field.onChange(event.target.value)}
                onBlur={field.onBlur}
                placeholder="Type custom industry"
                aria-label="Custom industry"
                className="bg-background"
                maxLength={150}
                autoFocus
              />
            </div>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function MoneyField({
  name,
  label,
  prefix,
  required = false,
}: {
  name: "discount" | "tax" | `projects.${number}.amount`;
  label: string;
  prefix?: string;
  required?: boolean;
}) {
  const { control } = useFormContext<QuoteValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel required={required}>{label}</FormLabel>
          <div className="relative">
            {prefix && (
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                {prefix}
              </span>
            )}
            <FormControl>
              <Input
                {...field}
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={field.value || ""}
                className={cn("bg-background tabular-nums", prefix && "pl-7")}
                onChange={(event) => {
                  const val = event.target.value;
                  field.onChange(val === "" ? 0 : Number(val));
                }}
              />
            </FormControl>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
