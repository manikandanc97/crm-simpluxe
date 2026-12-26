"use client";

import React from "react";
import { useForm, useWatch, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { ChevronDown } from "lucide-react";
import { Form } from "@/shared/ui/form";
import { FormInput, FormSelect, FormTextarea } from "@/shared/components/form-fields";
import { Button } from "@/shared/ui/button";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { AppIcon } from "@/shared/components/icons/icon-registry";
import { useDirtyForm } from "@/shared/hooks/use-dirty-form";
import { useCreateDeal, useUpdateDeal, useCompanies, useCustomers, useLeads } from "@/shared/hooks/use-crm";
import { useCurrency } from "@/shared/hooks/use-currency";
import { LEAD_SOURCE_OPTIONS } from "@/shared/types/lead";
import { DealStage } from "@/shared/types/pipeline";
import { capitalizeWords, PIPELINE_STAGE_LABELS } from "@/shared/utils/formatters";
import { cn } from "@/shared/lib/utils";

const STAGE_DEFAULT_PROBABILITY: Record<DealStage, string> = {
  [DealStage.PROPOSAL]: "25",
  [DealStage.NEGOTIATION]: "75",
  [DealStage.WON]: "100",
  [DealStage.LOST]: "0",
};

const dealSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  companyId: z.string().optional(),
  customerId: z.string().optional(),
  leadId: z.string().optional(),
  value: z.string().optional(),
  stage: z.enum([DealStage.PROPOSAL, DealStage.NEGOTIATION, DealStage.WON, DealStage.LOST]).optional(),
  probability: z.string().optional(),
  expectedCloseDate: z.string().optional(),
  source: z.string().optional(),
  description: z.string().optional(),
  lostReason: z.string().optional(),
});

type DealFormValues = z.infer<typeof dealSchema>;

interface DealFormInitialData {
  id: string;
  name?: string | null;
  companyId?: string | null;
  customerId?: string | null;
  leadId?: string | null;
  value?: string | number | null;
  stage?: DealStage | string | null;
  probability?: string | number | null;
  expectedCloseDate?: string | Date | null;
  source?: string | null;
  description?: string | null;
  lostReason?: string | null;
}

interface DealFormProps {
  initialData?: DealFormInitialData | null;
  initialStage?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export const DealForm = ({ initialData, initialStage, onSuccess, onCancel }: DealFormProps) => {
  const { mutateAsync: createMutate, isPending: isCreating } = useCreateDeal();
  const { mutateAsync: updateMutate, isPending: isUpdating } = useUpdateDeal();
  const { data: companiesData } = useCompanies();
  const { data: customersData } = useCustomers();
  const { data: leadsData } = useLeads();
  const { currencySymbol } = useCurrency();

  const isPending = isCreating || isUpdating;
  const resolvedStage =
    (initialData?.stage as DealStage | undefined) ||
    (initialStage as DealStage | undefined) ||
    DealStage.PROPOSAL;

  const [showMoreDetails, setShowMoreDetails] = React.useState(() =>
    Boolean(initialData)
  );

  const initialSource = initialData?.source?.trim() || "Direct";
  const sourceOptions = React.useMemo(() => {
    const list: string[] = [...LEAD_SOURCE_OPTIONS];
    if (initialSource && !list.includes(initialSource)) {
      list.unshift(initialSource);
    }
    return list.map((src) => ({ label: src, value: src }));
  }, [initialSource]);

  const form = useForm<DealFormValues>({
    resolver: zodResolver(dealSchema),
    defaultValues: {
      name: initialData?.name || "",
      companyId: initialData?.companyId || "none",
      customerId: initialData?.customerId || "none",
      leadId: initialData?.leadId || "none",
      value: initialData?.value?.toString() || "",
      stage: resolvedStage as DealStage.PROPOSAL | DealStage.NEGOTIATION | DealStage.WON | DealStage.LOST,
      probability: initialData?.probability?.toString() || STAGE_DEFAULT_PROBABILITY[resolvedStage] || "25",
      expectedCloseDate: initialData?.expectedCloseDate ? new Date(initialData.expectedCloseDate).toISOString().split('T')[0] : "",
      source: initialSource,
      description: initialData?.description || "",
      lostReason: initialData?.lostReason || "",
    },
  });

  const watchedStage = useWatch({ control: form.control, name: "stage" });
  const { isDirty, resetDirty } = useDirtyForm(form, form.formState.defaultValues);

  const onSubmit: SubmitHandler<DealFormValues> = async (data) => {
    try {
      const fallbackProb = data.stage ? STAGE_DEFAULT_PROBABILITY[data.stage] : "25";
      const payload = {
        name: capitalizeWords(data.name),
        companyId: data.companyId && data.companyId !== "none" ? data.companyId : null,
        customerId: data.customerId && data.customerId !== "none" ? data.customerId : null,
        leadId: data.leadId && data.leadId !== "none" ? data.leadId : null,
        value: parseFloat(data.value || "0"),
        stage: data.stage,
        probability: parseInt(data.probability || fallbackProb, 10),
        expectedCloseDate: data.expectedCloseDate || null,
        source: (data.source || "").trim() || "Direct",
        description: data.description?.trim() || null,
        ...(data.stage === DealStage.LOST
          ? { lostReason: data.lostReason?.trim() || null }
          : {}),
      };

      if (initialData) {
        await updateMutate({ id: initialData.id, data: payload });
      } else {
        await createMutate(payload);
      }
      resetDirty(form.getValues());
      onSuccess?.();
    } catch {
      // Error handled by hook
    }
  };

  const companyOptions = Array.isArray(companiesData?.companies)
    ? companiesData.companies.map((c: { id: string; name: string }) => ({ label: c.name, value: c.id }))
    : [];

  const customerOptions = Array.isArray(customersData?.customers)
    ? customersData.customers.map((c: { id: string; name: string }) => ({ label: c.name, value: c.id }))
    : [];

  const leadOptions = Array.isArray(leadsData?.leads)
    ? leadsData.leads.map((l: { id: string; name: string }) => ({ label: l.name, value: l.id }))
    : [];

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 p-1">
        <FormInput name="name" label="Deal Name" placeholder="Enter deal name" required />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormInput name="value" label={`Deal Value (${currencySymbol})`} placeholder="Enter deal value" />
          <FormSelect
            name="stage"
            label="Stage"
            placeholder="Select stage"
            options={[
              { label: PIPELINE_STAGE_LABELS[DealStage.PROPOSAL], value: DealStage.PROPOSAL },
              { label: PIPELINE_STAGE_LABELS[DealStage.NEGOTIATION], value: DealStage.NEGOTIATION },
              { label: PIPELINE_STAGE_LABELS[DealStage.WON], value: DealStage.WON },
              { label: PIPELINE_STAGE_LABELS[DealStage.LOST], value: DealStage.LOST },
            ]}
          />
        </div>

        <FormInput type="date" name="expectedCloseDate" label="Expected Close Date" placeholder="Select expected close date" />

        <button
          type="button"
          onClick={() => setShowMoreDetails((prev) => !prev)}
          aria-expanded={showMoreDetails}
          className="flex w-full items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground cursor-pointer"
        >
          <span>
            {showMoreDetails ? "Hide extra details" : "More details (company, lead, customer, source, probability, description)"}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 transition-transform",
              showMoreDetails && "rotate-180"
            )}
          />
        </button>

        {showMoreDetails && (
          <div className="space-y-4 rounded-lg border border-border/60 bg-muted/20 p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormSelect
                name="companyId"
                label="Company"
                placeholder="Select company"
                options={[{ label: "Select Company (Optional)", value: "none" }, ...companyOptions]}
              />
              <FormSelect
                name="customerId"
                label="Customer"
                placeholder="Select customer"
                options={[{ label: "Select Customer (Optional)", value: "none" }, ...customerOptions]}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormSelect
                name="leadId"
                label="Lead"
                placeholder="Select lead"
                options={[{ label: "Select Lead (Optional)", value: "none" }, ...leadOptions]}
              />
              <FormInput name="probability" label="Probability (%)" placeholder="Auto-set by stage" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormSelect
                name="source"
                label="Source"
                placeholder="Select source"
                options={sourceOptions}
              />
              {watchedStage === DealStage.LOST && (
                <FormInput
                  name="lostReason"
                  label="Lost Reason"
                  placeholder="Enter reason for lost deal"
                />
              )}
            </div>

            <FormTextarea
              name="description"
              label="Description"
              placeholder="Add deal notes or scope summary (optional)"
            />
          </div>
        )}

        <div className="crm-modal-actions flex justify-end gap-3 pt-4 border-t border-border mt-6">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
            <AppIcon name="close" size={15} className="mr-1.5" />
            Cancel
          </Button>
          <FormSubmitButton
            iconName={initialData ? "check" : "plus"}
            isDirty={isDirty}
            isPending={isPending}
            loadingText={initialData ? "Updating..." : "Creating..."}
          >
            {initialData ? "Update Deal" : "Create Deal"}
          </FormSubmitButton>
        </div>
      </form>
    </Form>
  );
};
