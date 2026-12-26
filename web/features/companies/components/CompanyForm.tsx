"use client";

import React from "react";
import { useForm, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form } from "@/shared/ui/form";
import { FormInput, FormSelect, FormTextarea } from "@/shared/components/form-fields";
import { Button } from "@/shared/ui/button";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { X } from "lucide-react";
import { useDirtyForm } from "@/shared/hooks/use-dirty-form";
import { useCreateCompany, useUpdateCompany } from "@/shared/hooks/use-crm";
import { capitalizeWords } from "@/shared/utils/formatters";

const companySchema = z.object({
  name: z.string().min(2, "Company Name must be at least 2 characters"),
  industry: z.string().optional(),
  website: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  phone: z.string().optional(),
  email: z.string().email("Invalid email address").optional().or(z.literal("")),
  address: z.string().optional(),
  notes: z.string().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

type CompanyFormValues = z.infer<typeof companySchema>;

interface CompanyFormInitialData {
  id: string;
  name?: string | null;
  industry?: string | null;
  website?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  status?: string | null;
}

interface CompanyFormProps {
  initialData?: CompanyFormInitialData | null;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export const CompanyForm = ({ initialData, onSuccess, onCancel }: CompanyFormProps) => {
  const { mutateAsync: createMutate, isPending: isCreating } = useCreateCompany();
  const { mutateAsync: updateMutate, isPending: isUpdating } = useUpdateCompany();

  const isPending = isCreating || isUpdating;

  const form = useForm<CompanyFormValues>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      name: initialData?.name || "",
      industry: initialData?.industry || "",
      website: initialData?.website || "",
      phone: initialData?.phone || "",
      email: initialData?.email || "",
      address: initialData?.address || "",
      notes: initialData?.notes || "",
      status: initialData?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    },
  });

  const { isDirty, resetDirty } = useDirtyForm(form, form.formState.defaultValues);

  const onSubmit: SubmitHandler<CompanyFormValues> = async (data) => {
    const payload: CompanyFormValues = {
      ...data,
      name: capitalizeWords(data.name),
      industry: data.industry ? capitalizeWords(data.industry) : data.industry,
    };
    try {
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

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 p-1">
        <FormInput name="name" label="Company Name" placeholder="Enter company name" required />
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormInput name="industry" label="Industry" placeholder="Enter industry" />
          <FormInput name="website" label="Website" placeholder="Enter website URL" />
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormInput name="email" label="Email Address" placeholder="Enter email address" />
          <FormInput name="phone" label="Phone Number" placeholder="Enter phone number" />
        </div>

        <FormSelect 
          name="status" 
          label="Status" 
          placeholder="Select status"
          options={[
            { label: "Active", value: "ACTIVE" },
            { label: "Inactive", value: "INACTIVE" },
          ]} 
        />

        <FormInput
          name="address"
          label="Address"
          placeholder="Enter company address (optional)"
        />

        <FormTextarea
          name="notes"
          label="Notes"
          placeholder="Add notes about this company (optional)"
        />

        <div className="crm-modal-actions flex justify-end gap-3 pt-4 border-t border-border mt-6">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
            <X className="w-3.5 h-3.5 mr-1.5 shrink-0" />
            Cancel
          </Button>
          <FormSubmitButton
            iconName={initialData ? "check" : "plus"}
            isDirty={isDirty}
            isPending={isPending}
            loadingText={initialData ? "Updating..." : "Creating..."}
          >
            {initialData ? "Update Company" : "Create Company"}
          </FormSubmitButton>
        </div>
      </form>
    </Form>
  );
};
