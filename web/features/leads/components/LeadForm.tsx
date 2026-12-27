"use client";

import React from "react";
import { useForm, useWatch, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { FieldIcon, FormInput, FormSelect, FormDatePicker } from "@/shared/components/form-fields";
import { ServiceMultiSelect, parseServiceList } from "./ServiceMultiSelect";
import { Textarea } from "@/shared/ui/textarea";
import { Button } from "@/shared/ui/button";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { AppIcon } from "@/shared/components/icons/icon-registry";
import { useDirtyForm } from "@/shared/hooks/use-dirty-form";
import {
  useCreateLead,
  useUpdateLead,
  useCreateCustomer,
  useUpdateCustomer,
  useCustomers,
} from "@/shared/hooks/use-crm";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { cn } from "@/shared/lib/utils";
import { useCurrency } from "@/shared/hooks/use-currency";
import { LEAD_SOURCE_OPTIONS, type LeadStatus, type LeadType } from "@/shared/types/lead";
import type { CustomerType } from "@/shared/types/customer";
import { capitalizeWords } from "@/shared/utils/formatters";

export type ContactFormType = "lead" | "customer";

const stageToStatus: Record<string, "NEW" | "CONTACTED" | "PROPOSAL_SENT" | "WON" | "LOST"> = {
  New: "NEW",
  "New Lead": "NEW",
  NEW: "NEW",
  Contacted: "CONTACTED",
  Negotiation: "CONTACTED",
  NEGOTIATION: "CONTACTED",
  CONTACTED: "CONTACTED",
  Proposal: "PROPOSAL_SENT",
  "Proposal Sent": "PROPOSAL_SENT",
  PROPOSAL: "PROPOSAL_SENT",
  PROPOSAL_SENT: "PROPOSAL_SENT",
  Won: "WON",
  WON: "WON",
  Lost: "LOST",
  LOST: "LOST",
};

const contactSchema = z
  .object({
    contactType: z.enum(["lead", "customer"]),
    name: z.string().trim().min(2, "Name must be at least 2 characters"),
    company: z.string().optional().or(z.literal("")),
    email: z.string().optional().or(z.literal("")),
    phone: z.string().optional().or(z.literal("")),
    // Lead fields
    customerId: z.string().optional().or(z.literal("")),
    leadStatus: z.enum(["NEW", "CONTACTED", "PROPOSAL_SENT", "WON", "LOST"]),
    source: z.string().optional().or(z.literal("")),
    serviceRequired: z.string().optional().or(z.literal("")),
    priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
    value: z.string().optional(),
    expectedCloseDate: z.date().optional(),
    followUpAt: z.date().optional(),
    notes: z.string().optional().or(z.literal("")),
    // Customer fields
    customerStatus: z.enum(["ACTIVE", "PREMIUM", "INACTIVE"]),
    revenue: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const emailValue = (data.email || "").trim();
    const phoneValue = (data.phone || "").trim();
    const companyValue = (data.company || "").trim();

    if (data.contactType === "lead") {
      if (!emailValue && !phoneValue) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["email"],
          message: "Provide either email or phone number",
        });
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phone"],
          message: "Provide either phone number or email",
        });
      }
      if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["email"],
          message: "Invalid email address",
        });
      }
    } else {
      if (companyValue.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["company"],
          message: "Company must be at least 2 characters",
        });
      }
      if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["email"],
          message: "Invalid email address",
        });
      }
    }
  });

type ContactFormValues = z.infer<typeof contactSchema>;

export interface ContactFormProps {
  defaultType?: ContactFormType;
  initialLead?: LeadType;
  initialCustomer?: CustomerType;
  initialStage?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export const ContactForm = ({
  defaultType = "lead",
  initialLead,
  initialCustomer,
  initialStage,
  onSuccess,
  onCancel,
}: ContactFormProps) => {
  const { mutateAsync: createLead, isPending: isCreatingLead } = useCreateLead();
  const { mutateAsync: updateLead, isPending: isUpdatingLead } = useUpdateLead();
  const { mutateAsync: createCustomer, isPending: isCreatingCustomer } = useCreateCustomer();
  const { mutateAsync: updateCustomer, isPending: isUpdatingCustomer } = useUpdateCustomer();
  const { currencySymbol } = useCurrency();

  const isEditing = Boolean(initialLead || initialCustomer);
  const resolvedInitialType: ContactFormType = initialCustomer
    ? "customer"
    : initialLead
      ? "lead"
      : defaultType;
  const [clientMode, setClientMode] = React.useState<"new" | "existing">("new");
  const { data: customersData, isLoading: isLoadingCustomers } = useCustomers(
    { limit: 100 },
    { enabled: resolvedInitialType === "lead" && !isEditing }
  );
  const existingCustomers = React.useMemo(
    () => (customersData?.customers ?? []) as CustomerType[],
    [customersData]
  );

  const isPending =
    isCreatingLead || isUpdatingLead || isCreatingCustomer || isUpdatingCustomer;

  const initialLeadStageKey =
    (initialLead as (LeadType & { stage?: string }) | undefined)?.stage ||
    initialLead?.status ||
    initialStage ||
    "";
  const resolvedLeadStatus =
    (initialLeadStageKey && stageToStatus[initialLeadStageKey]) ||
    "NEW";

  const initialSource = initialLead?.source?.trim() || "Direct";
  const sourceOptions = React.useMemo(() => {
    const list: string[] = [...LEAD_SOURCE_OPTIONS];
    if (initialSource && !list.includes(initialSource)) {
      list.unshift(initialSource);
    }
    return list.map((src) => ({ label: src, value: src }));
  }, [initialSource]);

  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      contactType: resolvedInitialType,
      name: initialLead?.name || initialCustomer?.name || "",
      company: initialLead?.company || initialCustomer?.company || "",
      email: initialLead?.email || initialCustomer?.email || "",
      phone: initialLead?.phone || initialCustomer?.phone || "",
      leadStatus: resolvedLeadStatus,
      customerId: initialLead?.customerId || "",
      source: initialSource,
      serviceRequired: initialLead?.serviceRequired || "",
      priority: initialLead?.priority
        ? (initialLead.priority.toUpperCase() as "LOW" | "MEDIUM" | "HIGH")
        : "MEDIUM",
      value: initialLead?.value?.replace(/[^0-9.]/g, "") || "",
      expectedCloseDate: initialLead?.expectedCloseDate
        ? new Date(initialLead.expectedCloseDate)
        : undefined,
      followUpAt: initialLead?.followUpAt ? new Date(initialLead.followUpAt) : undefined,
      notes: "",
      customerStatus:
        (initialCustomer?.status?.toUpperCase() as "ACTIVE" | "PREMIUM" | "INACTIVE") ||
        "ACTIVE",
      revenue: initialCustomer?.revenueValue?.toString() || "",
    },
  });

  const activeType = useWatch({ control: form.control, name: "contactType" });
  const selectedCustomerId = useWatch({ control: form.control, name: "customerId" });
  const { isDirty, resetDirty } = useDirtyForm(form, form.formState.defaultValues);

  const handleClientModeChange = (mode: "new" | "existing") => {
    setClientMode(mode);
    if (mode === "new") {
      form.setValue("customerId", "", { shouldDirty: false });
      form.setValue("name", "", { shouldDirty: false, shouldValidate: false });
      form.setValue("company", "", { shouldDirty: false, shouldValidate: false });
      form.setValue("phone", "", { shouldDirty: false, shouldValidate: false });
      form.setValue("email", "", { shouldDirty: false, shouldValidate: false });
    }
  };

  const handleSelectExistingCustomer = (customerId: string) => {
    form.setValue("customerId", customerId, { shouldDirty: true, shouldValidate: true });
    const match = existingCustomers.find((c) => c.id === customerId);
    if (!match) return;
    form.setValue("name", match.name || "", { shouldDirty: true, shouldValidate: true });
    form.setValue("company", match.company || "", { shouldDirty: true, shouldValidate: true });
    form.setValue("phone", match.phone || "", { shouldDirty: true, shouldValidate: true });
    form.setValue("email", match.email || "", { shouldDirty: true, shouldValidate: true });
  };

  const onSubmit: SubmitHandler<ContactFormValues> = async (data) => {
    try {
      let formattedPhone = data.phone?.trim() || "";
      if (formattedPhone && !formattedPhone.startsWith("+")) {
        formattedPhone = `+91 ${formattedPhone}`;
      }

      if (data.contactType === "lead") {
        const trimmedNote = (data.notes || "").trim();
        const payload = {
          name: capitalizeWords(data.name),
          company: capitalizeWords(data.company),
          email: (data.email || "").trim(),
          phone: formattedPhone,
          ...(data.customerId ? { customerId: data.customerId } : {}),
          stage: data.leadStatus as LeadStatus,
          source: (data.source || "").trim() || "Direct",
          serviceRequired: parseServiceList(data.serviceRequired).join(", ") || null,
          priority: data.priority as ReturnType<typeof JSON.parse>,
          value: data.value ? data.value.replace(/[^0-9.]/g, "") : "0",
          expectedCloseDate: data.expectedCloseDate ? data.expectedCloseDate.toISOString() : null,
          followUpAt: data.followUpAt ? data.followUpAt.toISOString() : null,
          ...(trimmedNote ? { notes: trimmedNote } : {}),
        };

        if (initialLead) {
          await updateLead({ id: initialLead.id, data: payload });
        } else {
          await createLead(payload);
        }
      } else {
        const revenueNum = parseFloat(data.revenue || "0") || 0;
        const payload = {
          name: capitalizeWords(data.name),
          company: capitalizeWords(data.company),
          email: (data.email || "").trim(),
          phone: formattedPhone || null,
          status: data.customerStatus,
          revenue: revenueNum,
        };

        if (initialCustomer) {
          await updateCustomer({ id: initialCustomer.id, data: payload });
        } else {
          await createCustomer(payload);
        }
      }

      resetDirty(form.getValues());
      onSuccess?.();
    } catch {
      // Error handled by hook
    }
  };

  const submitLabel = isEditing
    ? activeType === "lead"
      ? "Update Lead"
      : "Update Customer"
    : activeType === "lead"
      ? "Create Lead"
      : "Create Customer";

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {activeType === "lead" && !isEditing && (
          <div className="space-y-3">
            <div
              role="radiogroup"
              aria-label="Client type"
              className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1"
            >
              {(["new", "existing"] as const).map((mode) => {
                const active = clientMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleClientModeChange(mode)}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      active
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {mode === "new" ? "New Client" : "Existing Client"}
                  </button>
                );
              })}
            </div>

            {clientMode === "existing" && (
              <FormItem className="group">
                <FormLabel required>Existing Client</FormLabel>
                <Select
                  value={selectedCustomerId || ""}
                  onValueChange={handleSelectExistingCustomer}
                >
                  <div className="relative flex items-center w-full">
                    <FieldIcon iconName="user" />
                    <FormControl>
                      <SelectTrigger className="w-full pl-9">
                        <SelectValue
                          placeholder={
                            isLoadingCustomers ? "Loading clients…" : "Select an existing client"
                          }
                        />
                      </SelectTrigger>
                    </FormControl>
                  </div>
                  <SelectContent>
                    {existingCustomers.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-muted-foreground">
                        {isLoadingCustomers ? "Loading clients…" : "No existing clients found."}
                      </div>
                    ) : (
                      existingCustomers.map((client) => (
                        <SelectItem key={client.id} value={client.id}>
                          {client.name}
                          {client.company ? ` · ${client.company}` : ""}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormInput
            name="name"
            label={activeType === "lead" ? "Full Name" : "Customer Name"}
            placeholder={activeType === "lead" ? "Enter full name" : "Enter customer name"}
            required
          />
          <FormInput
            name="company"
            label="Company Name"
            placeholder={
              activeType === "lead" ? "Enter company name (optional)" : "Enter company name"
            }
            required={activeType === "customer"}
          />
        </div>

        <div className="space-y-1.5">
          {activeType === "lead" ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormInput
                  name="phone"
                  label="Phone Number"
                  type="tel"
                  placeholder="Enter phone number"
                />
                <FormInput
                  name="email"
                  label="Email Address"
                  type="email"
                  placeholder="Enter email address"
                />
              </div>
              <p className="crm-type-caption text-muted-foreground">
                Provide at least one contact method (phone or email).
              </p>
            </>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormInput
                name="phone"
                label="Phone Number"
                type="tel"
                placeholder="Enter phone number (optional)"
              />
              <FormInput
                name="email"
                label="Email Address"
                type="email"
                placeholder="Enter email address (optional)"
              />
            </div>
          )}
        </div>

        {activeType === "lead" ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormSelect
                name="leadStatus"
                label="Lead Status"
                placeholder="Select status"
                required
                options={[
                  { label: "New", value: "NEW" },
                  { label: "Contacted", value: "CONTACTED" },
                  { label: "Proposal Sent", value: "PROPOSAL_SENT" },
                  { label: "Won", value: "WON" },
                  { label: "Lost", value: "LOST" },
                ]}
              />
              <FormSelect
                name="source"
                label="Lead Source"
                placeholder="Select lead source"
                options={sourceOptions}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormInput
                name="value"
                label={`Estimated Budget (${currencySymbol})`}
                placeholder="Enter estimated budget (optional)"
              />
              <FormField
                control={form.control}
                name="serviceRequired"
                render={({ field }) => (
                  <FormItem className="group">
                    <FormLabel>Service Required</FormLabel>
                    <FormControl>
                      <ServiceMultiSelect
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        placeholder="Select services"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormSelect
                name="priority"
                label="Priority"
                placeholder="Select priority"
                required
                options={[
                  { label: "Low", value: "LOW" },
                  { label: "Medium", value: "MEDIUM" },
                  { label: "High", value: "HIGH" },
                ]}
              />
              <FormDatePicker
                name="followUpAt"
                label="Next Follow-up Date"
                placeholder="Select date"
              />
              <FormDatePicker
                name="expectedCloseDate"
                label="Expected Close Date"
                placeholder="Select date"
              />
            </div>

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="group">
                  <FormLabel>{initialLead ? "Add Note" : "Notes"}</FormLabel>
                  <div className="relative flex w-full">
                    <FieldIcon iconName="notes" align="top" />
                    <FormControl>
                      <Textarea
                        placeholder={
                          initialLead
                            ? "Add a follow-up note (optional)"
                            : "Requirement summary or call notes (optional)"
                        }
                        className="min-h-18 resize-none pl-9"
                        {...field}
                      />
                    </FormControl>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormSelect
              name="customerStatus"
              label="Client Status"
              placeholder="Select client status"
              required
              options={[
                { label: "Active", value: "ACTIVE" },
                { label: "Premium", value: "PREMIUM" },
                { label: "Inactive", value: "INACTIVE" },
              ]}
            />
            <FormInput
              name="revenue"
              label={`Annual Revenue (${currencySymbol})`}
              placeholder="Enter annual revenue"
            />
          </div>
        )}

        <div className="crm-modal-actions flex justify-end gap-3 pt-4 border-t border-border">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isPending}
            className="h-9 text-xs font-semibold rounded-lg px-4 gap-1.5 cursor-pointer"
          >
            <AppIcon name="close" size={15} className="mr-1" />
            Cancel
          </Button>
          <FormSubmitButton
            iconName={isEditing ? "check" : "plus"}
            isDirty={isDirty}
            isPending={isPending}
            disabled={activeType === "lead" && !isEditing && clientMode === "existing" && !selectedCustomerId}
            loadingText={isEditing ? "Updating…" : "Creating…"}
          >
            {submitLabel}
          </FormSubmitButton>
        </div>
      </form>
    </Form>
  );
};
