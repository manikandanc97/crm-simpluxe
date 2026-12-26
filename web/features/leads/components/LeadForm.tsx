"use client";

import React from "react";
import { useForm, useWatch, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { ChevronDown, UserPlus, Users } from "lucide-react";
import { Form } from "@/shared/ui/form";
import { FormInput, FormSelect, FormDatePicker, FormTextarea } from "@/shared/components/form-fields";
import { Button } from "@/shared/ui/button";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { AppIcon } from "@/shared/components/icons/icon-registry";
import { useDirtyForm } from "@/shared/hooks/use-dirty-form";
import {
  useCreateLead,
  useUpdateLead,
  useCreateCustomer,
  useUpdateCustomer,
} from "@/shared/hooks/use-crm";
import { useCurrency } from "@/shared/hooks/use-currency";
import { LEAD_SOURCE_OPTIONS, type LeadStatus, type LeadType } from "@/shared/types/lead";
import type { CustomerType } from "@/shared/types/customer";
import { cn } from "@/shared/lib/utils";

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
    leadStatus: z.enum(["NEW", "CONTACTED", "PROPOSAL_SENT", "WON", "LOST"]),
    source: z.string().optional().or(z.literal("")),
    serviceRequired: z.string().optional().or(z.literal("")),
    priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
    value: z.string().optional(),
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
  const resolvedInitialType: ContactFormType = initialLead
    ? "lead"
    : initialCustomer
      ? "customer"
      : defaultType;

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
      source: initialSource,
      serviceRequired: initialLead?.serviceRequired || "",
      priority: initialLead?.priority
        ? (initialLead.priority.toUpperCase() as "LOW" | "MEDIUM" | "HIGH")
        : "MEDIUM",
      value: initialLead?.value?.replace(/[^0-9.]/g, "") || "",
      followUpAt: initialLead?.followUpAt ? new Date(initialLead.followUpAt) : undefined,
      notes: "",
      customerStatus:
        (initialCustomer?.status?.toUpperCase() as "ACTIVE" | "PREMIUM" | "INACTIVE") ||
        "ACTIVE",
      revenue: initialCustomer?.revenueValue?.toString() || "",
    },
  });

  const activeType = useWatch({ control: form.control, name: "contactType" });
  const { isDirty, resetDirty } = useDirtyForm(form, form.formState.defaultValues);
  const [showMoreLeadFields, setShowMoreLeadFields] = React.useState(() =>
    Boolean(
      initialLead?.serviceRequired ||
        initialLead?.followUpAt ||
        (initialLead?.priority && initialLead.priority.toUpperCase() !== "MEDIUM")
    )
  );

  const onSubmit: SubmitHandler<ContactFormValues> = async (data) => {
    try {
      let formattedPhone = data.phone?.trim() || "";
      if (formattedPhone && !formattedPhone.startsWith("+")) {
        formattedPhone = `+91 ${formattedPhone}`;
      }

      if (data.contactType === "lead") {
        const trimmedNote = (data.notes || "").trim();
        const payload = {
          name: data.name.trim(),
          company: (data.company || "").trim(),
          email: (data.email || "").trim(),
          phone: formattedPhone,
          stage: data.leadStatus as LeadStatus,
          source: (data.source || "").trim() || "Direct",
          serviceRequired: (data.serviceRequired || "").trim() || null,
          priority: data.priority as ReturnType<typeof JSON.parse>,
          value: data.value ? data.value.replace(/[^0-9.]/g, "") : "0",
          followUpAt: data.followUpAt ? data.followUpAt.toISOString() : null,
          ...(trimmedNote ? { notes: trimmedNote } : {}),
        };

        if (initialLead) {
          await updateLead({ id: initialLead.id, data: payload });
        } else {
          await createLead(payload);
        }
      } else {
        const payload = {
          name: data.name.trim(),
          company: (data.company || "").trim(),
          email: (data.email || "").trim(),
          status: data.customerStatus,
          revenueValue: parseFloat(data.revenue || "0") || 0,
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
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        {!isEditing && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground">Contact Type</p>
            <div
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-muted/60 border border-border/60"
              role="group"
              aria-label="Contact type"
            >
              {(
                [
                  { value: "lead", label: "Lead", icon: UserPlus },
                  { value: "customer", label: "Customer", icon: Users },
                ] as const
              ).map(({ value, label, icon: Icon }) => {
                const isSelected = activeType === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => form.setValue("contactType", value, { shouldDirty: false })}
                    className={cn(
                      "flex items-center justify-center gap-2 h-9 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                      isSelected
                        ? "bg-background text-foreground shadow-xs border border-border/60"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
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

        <div className="space-y-2">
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
              <p className="text-xs text-muted-foreground">
                Provide at least one contact method (phone number or email address).
              </p>
            </>
          ) : (
            <FormInput
              name="email"
              label="Email Address"
              type="email"
              placeholder="Enter email address (optional)"
            />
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

            <FormInput
              name="value"
              label={`Estimated Budget (${currencySymbol})`}
              placeholder="Enter estimated budget (optional)"
            />

            <button
              type="button"
              onClick={() => setShowMoreLeadFields((prev) => !prev)}
              aria-expanded={showMoreLeadFields}
              className="flex w-full items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground cursor-pointer"
            >
              <span>
                {showMoreLeadFields ? "Hide extra details" : "More details (priority, follow-up, notes)"}
              </span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform",
                  showMoreLeadFields && "rotate-180"
                )}
              />
            </button>

            {showMoreLeadFields && (
              <div className="space-y-4 rounded-lg border border-border/60 bg-muted/20 p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput
                    name="serviceRequired"
                    label="Service Required"
                    placeholder="e.g., Website design, CRM setup"
                  />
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
                </div>

                <FormDatePicker
                  name="followUpAt"
                  label="Next Follow-up Date"
                  placeholder="Select follow-up date"
                />

                <FormTextarea
                  name="notes"
                  label={initialLead ? "Add Note" : "Notes"}
                  placeholder={
                    initialLead
                      ? "Add a follow-up note (optional)"
                      : "Requirement summary or call notes (optional)"
                  }
                />
              </div>
            )}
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

        <div className="flex justify-end gap-3 pt-4 border-t border-border">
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
            loadingText={isEditing ? "Updating…" : "Creating…"}
          >
            {submitLabel}
          </FormSubmitButton>
        </div>
      </form>
    </Form>
  );
};
