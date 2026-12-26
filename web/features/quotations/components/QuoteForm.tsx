"use client";

import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { useAuth } from "@/features/auth/components/auth-provider";
import { CRMDeleteDialog } from "@/shared/components/crm/CRMDeleteDialog";
import { QuoteFormSkeleton } from "@/shared/components/skeletons";
import { UnsavedWarning } from "@/shared/components/unsaved-warning";
import { useQuotationSettings } from "@/shared/hooks/crm/use-quotation-settings";
import {
  useCreateQuotation,
  useLeads,
  useQuotationDeals,
  useUpdateQuotation,
} from "@/shared/hooks/use-crm";
import { useDirtyForm } from "@/shared/hooks/use-dirty-form";
import { useUnsavedChangesGuard } from "@/shared/hooks/use-unsaved-changes-guard";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import type { QuotationType } from "@/shared/types/quotation";
import { Form } from "@/shared/ui/form";
import { formatQuotationMoney, quotationProjectTotals } from "@/shared/validations/quotation";
import {
  buildDefaultQuoteValues,
  hasProjectContent,
  lastStep,
  LOCKED_STAGES,
  makeDefaultScopeSection,
  makeProject,
  makeScopeSection,
  quotationSteps,
  QUOTE_CURRENCY,
  type QuoteValues,
  resolveQuotation,
} from "./quote-form/quote-form-helpers";
import { QuoteFormActionBar } from "./quote-form/QuoteFormActionBar";
import { QuoteInfoSection } from "./quote-form/QuoteInfoSection";
import { QuotePricingSidebar } from "./quote-form/QuotePricingSidebar";
import { QuoteProjectsSection } from "./quote-form/QuoteProjectsSection";
import { QuoteScopeSection } from "./quote-form/QuoteScopeSection";

export function QuoteForm({
  initialData,
  dealId,
  leadId,
}: {
  initialData?: QuotationType;
  dealId?: string;
  leadId?: string;
}) {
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
  const [leadSearch, setLeadSearch] = useState("");
  const [selectedLeadBudget, setSelectedLeadBudget] = useState(0);
  const deferredSearch = useDeferredValue(search);
  const deferredLeadSearch = useDeferredValue(leadSearch);
  const [action, setAction] = useState<"save" | "preview">("save");
  const [step, setStep] = useState(0);
  const [preview, setPreview] = useState<QuotationType | null>(null);
  const formElement = useRef<HTMLFormElement>(null);
  const focusStep = useRef(false);
  const submitting = useRef(false);
  const [pendingRemoveProjectIndex, setPendingRemoveProjectIndex] = useState<number | null>(null);
  const appliedDeal = useRef<string | undefined>(initialData?.dealId ?? undefined);
  const appliedLead = useRef<string | undefined>(initialData?.leadId ?? undefined);

  const [defaultValues] = useState<QuoteValues>(() =>
    buildDefaultQuoteValues(initialData, dealId, leadId)
  );

  const form = useForm<QuoteValues>({
    resolver: (values, context, options) =>
      resolveQuotation(
        values.commonScope.enabled
          ? values
          : { ...values, commonScope: { enabled: false, sections: [] } },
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
    const heading = formElement.current?.querySelector<HTMLElement>(
      `#${quotationSteps[step].headingId}`
    );
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }, [step]);

  const { isDirty, resetDirty } = useDirtyForm(form, defaultValues);
  const {
    fields: projectFields,
    append: appendProject,
    remove: removeProject,
  } = useFieldArray({ control: form.control, name: "projects" });

  const handleRequestRemoveProject = (projectIndex: number) => {
    const project = form.getValues(`projects.${projectIndex}`);
    if (hasProjectContent(project)) {
      setPendingRemoveProjectIndex(projectIndex);
    } else {
      removeProject(projectIndex);
    }
  };

  const pendingProjectName =
    pendingRemoveProjectIndex !== null
      ? form.getValues(`projects.${pendingRemoveProjectIndex}.name`)?.trim()
      : "";

  const {
    fields: scopeSectionFields,
    append: appendScopeSection,
    remove: removeScopeSection,
  } = useFieldArray({ control: form.control, name: "commonScope.sections" });

  const selectedDealId = useWatch({ control: form.control, name: "dealId" });
  const selectedLeadId = useWatch({ control: form.control, name: "leadId" });
  const selectedCustomerId = useWatch({ control: form.control, name: "customerId" });
  const watchedProjectsRaw = useWatch({ control: form.control, name: "projects" });
  const watchedProjects = useMemo(() => watchedProjectsRaw ?? [], [watchedProjectsRaw]);
  const watchedScopeEnabled = useWatch({ control: form.control, name: "commonScope.enabled" });
  const discount = useWatch({ control: form.control, name: "discount" }) ?? 0;
  const tax = useWatch({ control: form.control, name: "tax" }) ?? 0;

  const isMultiProject = projectFields.length > 1;

  const { data: leadData, isFetching: isFetchingLeads } = useLeads(
    { limit: 50, search: deferredLeadSearch || undefined },
    { enabled: true }
  );
  const leadOptions = leadData?.leads ?? [];
  const selectedLead = leadOptions.find((l) => l.id === selectedLeadId);
  const activeLeadBudget =
    selectedLead && typeof selectedLead.valueAmount === "number"
      ? selectedLead.valueAmount
      : selectedLeadBudget;

  const { data: options = [], isError, isFetching, refetch } = useQuotationDeals(
    deferredSearch,
    selectedDealId,
    Boolean(initialData),
    showDealPicker || Boolean(selectedDealId)
  );
  const selectedDeal = options.find((deal) => deal.id === selectedDealId);

  useEffect(() => {
    if (!selectedLead || appliedLead.current === selectedLeadId) return;
    appliedLead.current = selectedLeadId;
    if (selectedLead.customerId) {
      form.setValue("customerId", selectedLead.customerId, { shouldDirty: false });
    }
    if (!form.getValues("customerCompany")) {
      form.setValue("customerCompany", selectedLead.company || selectedLead.name, {
        shouldValidate: true,
      });
    }
    if (!form.getValues("client")) {
      form.setValue("client", selectedLead.name || selectedLead.company || "");
    }
    if (!form.getValues("customerEmail") && selectedLead.email) {
      form.setValue("customerEmail", selectedLead.email, { shouldValidate: true });
    }
    if (!form.getValues("customerPhone") && selectedLead.phone) {
      form.setValue("customerPhone", selectedLead.phone, { shouldValidate: true });
    }
    if (!form.getValues("projects.0.name") && selectedLead.serviceRequired) {
      form.setValue("projects.0.name", selectedLead.serviceRequired, {
        shouldValidate: true,
      });
    }
    if (
      typeof selectedLead.valueAmount === "number" &&
      selectedLead.valueAmount > 0 &&
      !(Number(form.getValues("projects.0.amount")) > 0)
    ) {
      form.setValue("projects.0.amount", selectedLead.valueAmount, {
        shouldValidate: true,
      });
    }
  }, [form, selectedLeadId, selectedLead]);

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

  const zeroAmountCount = useMemo(
    () =>
      watchedProjects.reduce(
        (count, project) => count + (Number(project?.amount) > 0 ? 0 : 1),
        0
      ),
    [watchedProjects]
  );

  function handleSplitLeadBudget() {
    if (!(activeLeadBudget > 0) || projectFields.length === 0) return;
    const unlockedIndices = projectFields
      .map((_, index) => index)
      .filter((index) => {
        const stage = watchedProjects[index]?.dealStage;
        return !(stage && LOCKED_STAGES.has(stage));
      });
    if (unlockedIndices.length === 0) return;

    const lockedPaise = projectFields.reduce((sum, _, index) => {
      const stage = watchedProjects[index]?.dealStage;
      if (stage && LOCKED_STAGES.has(stage)) {
        return sum + BigInt(Math.round((Number(watchedProjects[index]?.amount) || 0) * 100));
      }
      return sum;
    }, BigInt(0));

    const remainingPaise = BigInt(Math.round(activeLeadBudget * 100)) - lockedPaise;
    if (remainingPaise <= BigInt(0)) return;

    const count = BigInt(unlockedIndices.length);
    const share = remainingPaise / count;
    const remainder = remainingPaise % count;

    unlockedIndices.forEach((projectIndex, position) => {
      const valuePaise = position === 0 ? share + remainder : share;
      form.setValue(`projects.${projectIndex}.amount`, Number(valuePaise) / 100, {
        shouldValidate: true,
        shouldDirty: true,
      });
    });
  }

  const pending = form.formState.isSubmitting || create.isPending || update.isPending;
  const unsavedGuard = useUnsavedChangesGuard({ isDirty: isDirty && !pending });
  const permitted = initialData
    ? hasPermission(PERMISSIONS.QUOTATIONS_UPDATE) ||
      hasPermission(PERMISSIONS.QUOTATIONS_UPDATE_ASSIGNED)
    : hasPermission(PERMISSIONS.QUOTATIONS_CREATE);

  function openPreview() {
    const data = form.getValues();
    setPreview({
      ...data,
      id: initialData?.id ?? "draft-preview",
      quoteId: initialData?.quoteId,
      status: initialData?.status ?? "DRAFT",
      revisionNumber: initialData?.revisionNumber,
      amount: formatQuotationMoney(total, QUOTE_CURRENCY),
      amountValue: Number(total) / 100,
      client: data.client?.trim() || data.customerCompany.trim(),
      projectTitle: data.projectTitle?.trim(),
      projects: data.projects.map((project) => ({
        ...project,
        name: project.name.trim(),
        services: project.services.filter(
          (service) => service.name.trim() || service.description?.trim()
        ),
      })),
      validTill: data.validTill,
      validTillValue: data.validTill || null,
      currency: QUOTE_CURRENCY,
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
          : data.projectTitle?.trim() || data.projects[0].name.trim();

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
        leadId: data.leadId || undefined,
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
      router.replace(
        destination === "preview" ? `/quotations/${result.id}/pdf` : `/quotations/${result.id}`
      );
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
      <div
        className="rounded-xl border border-destructive/25 bg-destructive/5 p-6 text-sm text-destructive"
        role="alert"
      >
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
          void form.handleSubmit(
            (data) => save(data, destination),
            (errors) => {
              const errorStep = quotationSteps.findIndex(({ fields }) =>
                fields.some((field) => errors[field])
              );
              if (errorStep >= 0) goToStep(errorStep);
            }
          )(event);
        }}
      >
        <fieldset disabled={pending} className="grid flex-1 min-w-0 items-start gap-5 pb-5 xl:grid-cols-12">
          <div className="min-w-0 space-y-5 xl:col-span-8">
            <QuoteInfoSection
              hidden={step !== 0}
              initialData={initialData}
              pending={pending}
              isMultiProject={isMultiProject}
              projectCount={projectFields.length}
              selectedLeadId={selectedLeadId}
              leadOptions={leadOptions}
              isFetchingLeads={isFetchingLeads}
              leadSearch={leadSearch}
              setLeadSearch={setLeadSearch}
              onSelectLead={(id) => {
                appliedLead.current = id;
                const matched = leadOptions.find((l) => l.id === id);
                setSelectedLeadBudget(matched?.valueAmount ?? 0);
              }}
              selectedCustomerId={selectedCustomerId}
              showDealPicker={showDealPicker}
              setShowDealPicker={setShowDealPicker}
              selectedDealId={selectedDealId}
              selectedDeal={selectedDeal}
              dealOptions={options}
              dealSearch={search}
              setDealSearch={setSearch}
              isFetchingDeals={isFetching}
              isDealsError={isError}
              refetchDeals={() => void refetch()}
              onSelectDeal={(id) => {
                appliedDeal.current = id;
              }}
            />

            <QuoteProjectsSection
              hidden={step !== 1}
              active={step === 1}
              isMultiProject={isMultiProject}
              projectCountLabel={projectCountLabel}
              projectFields={projectFields}
              watchedProjects={watchedProjects}
              projectsError={form.formState.errors.projects}
              onRequestRemoveProject={handleRequestRemoveProject}
              onAddProject={() => appendProject(makeProject())}
            />

            <QuoteScopeSection
              hidden={step !== 2}
              active={step === 2}
              control={form.control}
              isMultiProject={isMultiProject}
              scopeEnabled={watchedScopeEnabled}
              scopeSectionFields={scopeSectionFields}
              onEnableDefaultSection={() => appendScopeSection(makeDefaultScopeSection())}
              onAddSection={() => appendScopeSection(makeScopeSection())}
              onRemoveSection={removeScopeSection}
            />
          </div>

          <QuotePricingSidebar
            projectCountLabel={projectCountLabel}
            isMultiProject={isMultiProject}
            subtotal={subtotal}
            discountPaise={discountPaise}
            taxPaise={taxPaise}
            total={total}
            allocations={allocations}
            watchedProjects={watchedProjects}
            leadBudget={activeLeadBudget}
            zeroAmountCount={zeroAmountCount}
            onSplitLeadBudget={handleSplitLeadBudget}
          />
        </fieldset>

        <QuoteFormActionBar
          initialData={initialData}
          draftBranding={draftBranding}
          isDirty={isDirty}
          pending={pending}
          isValidating={form.formState.isValidating}
          action={action}
          step={step}
          projectCountLabel={projectCountLabel}
          total={total}
          preview={preview}
          onBack={() => goToStep(step - 1)}
          onOpenPreview={openPreview}
          onClosePreview={() => setPreview(null)}
        />
      </form>
      <UnsavedWarning
        open={unsavedGuard.isOpen}
        onOpenChange={(open) => {
          if (!open) unsavedGuard.cancelLeave();
        }}
        onConfirm={unsavedGuard.confirmLeave}
        onCancel={unsavedGuard.cancelLeave}
      />
      <CRMDeleteDialog
        isOpen={pendingRemoveProjectIndex !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRemoveProjectIndex(null);
        }}
        title="Remove project?"
        description={
          pendingProjectName
            ? `Are you sure you want to remove "${pendingProjectName}"? Its details and services will be lost.`
            : `Project ${(pendingRemoveProjectIndex ?? 0) + 1} has entered details. Are you sure you want to remove it?`
        }
        confirmLabel="Remove project"
        onConfirm={() => {
          if (pendingRemoveProjectIndex !== null) {
            removeProject(pendingRemoveProjectIndex);
            setPendingRemoveProjectIndex(null);
          }
        }}
      />
    </Form>
  );
}
