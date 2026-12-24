"use client";

import React from "react";
import { useForm, useWatch, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { UserPlus, Users } from "lucide-react";
import { Form } from "@/shared/ui/form";
import { FormInput, FormSelect, FormDatePicker } from "@/shared/components/form-fields";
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
import type { LeadStatus, LeadType } from "@/shared/types/lead";
import type { CustomerType } from "@/shared/types/customer";
import { cn } from "@/shared/lib/utils";

export type ContactFormType = "lead" | "customer";

const stageToStatus: Record<string, "PROPOSAL_SENT" | "CONTACTED" | "WON" | "LOST"> = {
  Proposal: "PROPOSAL_SENT",
  "Proposal Sent": "PROPOSAL_SENT",
  PROPOSAL: "PROPOSAL_SENT",
  PROPOSAL_SENT: "PROPOSAL_SENT",
  NEW: "PROPOSAL_SENT",
  "New Lead": "PROPOSAL_SENT",
  Negotiation: "CONTACTED",
  Contacted: "CONTACTED",
  NEGOTIATION: "CONTACTED",
  CONTACTED: "CONTACTED",
  Won: "WON",
  WON: "WON",
  Lost: "LOST",
  LOST: "LOST",
};

const contactSchema = z
  .object({
    contactType: z.enum(["lead", "customer"]),
    name: z.string().min(2, "Name must be at least 2 characters"),
    company: z.string().min(2, "Company must be at least 2 characters"),
    email: z.string().optional().or(z.literal("")),
    phone: z.string().optional(),
    // Lead fields
    leadStatus: z.enum(["NEW", "CONTACTED", "PROPOSAL_SENT", "WON", "LOST"]),
    priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
    value: z.string().optional(),
    followUpAt: z.date().optional(),
    // Customer fields
    customerStatus: z.enum(["ACTIVE", "PREMIUM", "INACTIVE"]),
    revenue: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const emailValue = (data.email || "").trim();
    if (data.contactType === "lead") {
      if (!emailValue) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["email"],
          message: "Email address is required for leads",
        });
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["email"],
          message: "Invalid email address",
        });
      }
    } else if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Invalid email address",
      });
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
    "PROPOSAL_SENT";

  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      contactType: resolvedInitialType,
      name: initialLead?.name || initialCustomer?.name || "",
      company: initialLead?.company || initialCustomer?.company || "",
      email: initialLead?.email || initialCustomer?.email || "",
      phone: initialLead?.phone || "",
      leadStatus: resolvedLeadStatus,
      priority: initialLead?.priority
        ? (initialLead.priority.toUpperCase() as "LOW" | "MEDIUM" | "HIGH")
        : "MEDIUM",
      value: initialLead?.value?.replace(/[^0-9.]/g, "") || "",
      followUpAt: initialLead?.followUpAt ? new Date(initialLead.followUpAt) : undefined,
      customerStatus:
        (initialCustomer?.status?.toUpperCase() as "ACTIVE" | "PREMIUM" | "INACTIVE") ||
        "ACTIVE",
      revenue: initialCustomer?.revenueValue?.toString() || "",
    },
  });

  const activeType = useWatch({ control: form.control, name: "contactType" });
  const { isDirty, resetDirty } = useDirtyForm(form, form.formState.defaultValues);

  const onSubmit: SubmitHandler<ContactFormValues> = async (data) => {
    try {
      if (data.contactType === "lead") {
        let formattedPhone = data.phone;
        if (
          formattedPhone &&
          formattedPhone.trim() !== "" &&
          !formattedPhone.trim().startsWith("+")
        ) {
          formattedPhone = `+91 ${formattedPhone.trim()}`;
        }

        const payload = {
          name: data.name,
          company: data.company,
          email: (data.email || "").trim(),
          phone: formattedPhone,
          stage: data.leadStatus as LeadStatus,
          priority: data.priority as ReturnType<typeof JSON.parse>,
          value: data.value ? data.value.replace(/[^0-9.]/g, "") : "0",
          followUpAt: data.followUpAt ? data.followUpAt.toISOString() : null,
        };

        if (initialLead) {
          await updateLead({ id: initialLead.id, data: payload });
        } else {
          await createLead(payload);
        }
      } else {
        const payload = {
          name: data.name,
          company: data.company,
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
            label="Company"
            placeholder="Enter company name"
            required
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormInput
            name="email"
            label="Email Address"
            required={activeType === "lead"}
            placeholder={
              activeType === "lead" ? "Enter email address" : "Enter email address (optional)"
            }
          />
          <FormInput
            name="phone"
            label="Phone Number"
            placeholder="Enter phone number"
          />
        </div>

        {activeType === "lead" ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormSelect
                name="leadStatus"
                label="Status"
                placeholder="Select status"
                required
                options={[
                  { label: "Proposal", value: "PROPOSAL_SENT" },
                  { label: "Negotiation", value: "CONTACTED" },
                  { label: "Won", value: "WON" },
                  { label: "Lost", value: "LOST" },
                ]}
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormInput
                name="value"
                label={`Estimated Value (${currencySymbol})`}
                placeholder="Enter estimated value"
              />
              <FormDatePicker
                name="followUpAt"
                label="Follow-up Date"
                placeholder="Select follow-up date"
              />
            </div>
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
            loadingText={isEditing ? "Updating..." : "Creating..."}
          >
            {submitLabel}
          </FormSubmitButton>
        </div>
      </form>
    </Form>
  );
};
