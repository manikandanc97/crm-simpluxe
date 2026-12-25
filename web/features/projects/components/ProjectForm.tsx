"use client";

import React, { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Loader2, Lock, X } from "lucide-react";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { DateInput } from "@/shared/ui/date-picker";
import { Textarea } from "@/shared/ui/textarea";
import { Button } from "@/shared/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { FieldIcon } from "@/shared/components/form-fields";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { AppIcon } from "@/shared/components/icons/icon-registry";
import { useCompanies, useCustomers, useDeals, useEmployees } from "@/shared/hooks/use-crm";
import { useCreateProject, useUpdateProject, useTransitionProjectStatus } from "@/shared/hooks/use-projects";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import type { ProjectRecord, ProjectStatus, ProjectTaxBasis } from "@/shared/types/project";
import { ALLOWED_PROJECT_TRANSITIONS, PROJECT_STATUS_META, toDateInputValue } from "../utils/project-display";
import { PROJECT_WORK_TYPES } from "@/shared/constants/project-work-types";

const projectFormSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(200),
  dealId: z.string().optional(),
  companyId: z.string().optional(),
  customerId: z.string().optional(),
  ownerId: z.string().optional(),
  description: z.string().max(5000).optional(),
  contractValue: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v),
      "Enter a non-negative amount with up to 2 decimal places"
    )
    .optional(),
  taxBasis: z.enum(["UNSPECIFIED", "EXCLUSIVE_OF_TAX", "INCLUSIVE_OF_TAX"]),
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD", "COMPLETED", "CLOSED", "CANCELLED"]),
  startDate: z.string().optional(),
});

type ProjectFormValues = z.infer<typeof projectFormSchema>;

interface ProjectFormProps {
  project?: ProjectRecord | null;
  canEditFinancials?: boolean;
  onSuccess?: (project: ProjectRecord) => void;
  onCancel?: () => void;
}

const NONE_VALUE = "__NONE__";

function FormSectionHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="space-y-0.5 pb-1">
      <h2 className="text-sm font-semibold text-foreground tracking-tight">
        {title}
      </h2>
      {description && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
    </div>
  );
}

export function ProjectForm({
  project,
  canEditFinancials = true,
  onSuccess,
  onCancel,
}: ProjectFormProps) {
  const isEdit = Boolean(project);
  const isClosed = project?.status === "CLOSED";
  const createMutation = useCreateProject();
  const updateMutation = useUpdateProject(project?.id || "");
  const statusMutation = useTransitionProjectStatus(project?.id || "");
  const { hasPermission } = useAuth();
  const canTransition = hasPermission(PERMISSIONS.PROJECTS_TRANSITION);

  const { data: dealsData } = useDeals();
  const { data: companiesData } = useCompanies();
  const { data: customersData } = useCustomers();
  const { data: employeesData } = useEmployees();

  const deals = useMemo(() => {
    const list = Array.isArray(dealsData) ? dealsData : dealsData?.deals ?? [];
    return list as Array<{
      id: string;
      name?: string;
      title?: string;
      companyId?: string | null;
      customerId?: string | null;
      value?: number | string | null;
    }>;
  }, [dealsData]);

  const companies = useMemo(() => {
    const list = Array.isArray(companiesData)
      ? companiesData
      : companiesData?.companies ?? [];
    return list as Array<{ id: string; name: string }>;
  }, [companiesData]);

  const customers = useMemo(() => {
    const list = Array.isArray(customersData)
      ? customersData
      : customersData?.customers ?? [];
    return list as Array<{ id: string; name: string }>;
  }, [customersData]);

  const employees = useMemo(() => {
    return (employeesData?.employees ?? []) as Array<{
      id: string;
      name?: string | null;
      email?: string | null;
    }>;
  }, [employeesData]);

  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: project
      ? {
          name: project.name,
          dealId: project.dealId,
          companyId: project.companyId || NONE_VALUE,
          customerId: project.customerId || NONE_VALUE,
          ownerId: project.ownerId || NONE_VALUE,
          description: project.description || "",
          contractValue: project.contractValue ?? "",
          taxBasis: project.taxBasis,
          status: project.status,
          startDate: toDateInputValue(project.startDate),
        }
      : {
          name: "",
          dealId: "",
          companyId: NONE_VALUE,
          customerId: NONE_VALUE,
          ownerId: NONE_VALUE,
          description: "",
          contractValue: "0",
          taxBasis: "EXCLUSIVE_OF_TAX",
          status: "NOT_STARTED",
          startDate: "",
        },
  });

  useEffect(() => {
    if (!project) return;
    form.reset({
      name: project.name,
      dealId: project.dealId,
      companyId: project.companyId || NONE_VALUE,
      customerId: project.customerId || NONE_VALUE,
      ownerId: project.ownerId || NONE_VALUE,
      description: project.description || "",
      contractValue: project.contractValue ?? "",
      taxBasis: project.taxBasis,
      status: project.status,
      startDate: toDateInputValue(project.startDate),
    });
    if (canEditFinancials && project.taxBasis === "UNSPECIFIED") {
      form.setValue("taxBasis", "EXCLUSIVE_OF_TAX", { shouldDirty: true });
    }
  }, [project, form, canEditFinancials]);

  const isPending = createMutation.isPending || updateMutation.isPending || statusMutation.isPending;

  const handleDealSelect = (dealId: string) => {
    form.setValue("dealId", dealId, { shouldValidate: true, shouldDirty: true });
    const selected = deals.find((d) => d.id === dealId);
    if (!selected) return;
    if (!form.getValues("name")) {
      form.setValue("name", selected.name || selected.title || "", {
        shouldDirty: true,
      });
    }
    if (selected.companyId) {
      form.setValue("companyId", selected.companyId, { shouldDirty: true });
    }
    if (selected.customerId) {
      form.setValue("customerId", selected.customerId, { shouldDirty: true });
    }
    if (selected.value !== null && selected.value !== undefined) {
      form.setValue("contractValue", String(selected.value), {
        shouldDirty: true,
      });
    }
  };

  const onSubmit = async (values: ProjectFormValues) => {
    if (!isEdit && !values.dealId?.trim()) {
      form.setError("dealId", { message: "Select a deal to link this project" });
      return;
    }

    const companyId =
      values.companyId && values.companyId !== NONE_VALUE ? values.companyId : null;
    const customerId =
      values.customerId && values.customerId !== NONE_VALUE ? values.customerId : null;
    const ownerId =
      values.ownerId && values.ownerId !== NONE_VALUE ? values.ownerId : null;

    try {
      if (isEdit && project) {
        const detailsChanged = (values.description?.trim() || "") !== (project.description ?? "") ||
          (canEditFinancials && values.taxBasis !== project.taxBasis);
        let updated = project;
        if (detailsChanged) updated = await updateMutation.mutateAsync({
          description: values.description?.trim() || null,
          ...(canEditFinancials && !isClosed ? { taxBasis: values.taxBasis as ProjectTaxBasis } : {}),
        });
        if (values.status !== project.status) {
          updated = await statusMutation.mutateAsync({ status: values.status as ProjectStatus });
        }
        onSuccess?.(updated);
      } else {
        const created = await createMutation.mutateAsync({
          dealId: values.dealId!.trim(),
          name: values.name.trim(),
          description: values.description?.trim() || null,
          companyId,
          customerId,
          ownerId,
          contractValue: values.contractValue || "0",
          taxBasis: values.taxBasis as ProjectTaxBasis,
          currency: "INR",
          startDate: values.startDate || null,
        });
        onSuccess?.(created);
      }
    } catch {
      // Handled via mutation toast
    }
  };

  if (isEdit) {
    const existingWork = project?.description;
    return <Form {...form}><form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem className="min-w-0 grid-cols-1 sm:col-span-2">
              <FormLabel>Type of work</FormLabel>
              <Select
                value={field.value || NONE_VALUE}
                onValueChange={(value) => field.onChange(value === NONE_VALUE ? "" : value)}
              >
                <div className="relative flex items-center w-full group">
                  <FieldIcon iconName="modules" />
                  <FormControl>
                    <SelectTrigger className="w-full min-w-0 pl-9 *:data-[slot=select-value]:min-w-0">
                      <SelectValue>
                        <span className="truncate">{field.value || "Not set"}</span>
                      </SelectValue>
                    </SelectTrigger>
                  </FormControl>
                </div>
                <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                  <SelectItem value={NONE_VALUE}>Not set</SelectItem>
                  {existingWork && !PROJECT_WORK_TYPES.some((work) => work === existingWork) && (
                    <SelectItem value={existingWork} className="whitespace-pre-wrap wrap-anywhere">
                      {existingWork}
                    </SelectItem>
                  )}
                  {PROJECT_WORK_TYPES.map((work) => (
                    <SelectItem key={work} value={work}>{work}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField control={form.control} name="status" render={({ field }) => <FormItem><FormLabel>Status</FormLabel><Select value={field.value} onValueChange={field.onChange} disabled={!canTransition || isClosed}><div className="relative flex items-center w-full group"><FieldIcon iconName="tag" /><FormControl><SelectTrigger className="w-full pl-9"><SelectValue /></SelectTrigger></FormControl></div><SelectContent><SelectItem value={project!.status}>{PROJECT_STATUS_META[project!.status].label}</SelectItem>{ALLOWED_PROJECT_TRANSITIONS[project!.status].filter((status) => status !== "CLOSED").map((status) => <SelectItem key={status} value={status}>{PROJECT_STATUS_META[status].label}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} />
        {canEditFinancials && <FormField control={form.control} name="taxBasis" render={({ field }) => <FormItem><FormLabel>GST Basis</FormLabel><Select value={field.value} onValueChange={field.onChange} disabled={isClosed}><div className="relative flex items-center w-full group"><FieldIcon iconName="invoices" /><FormControl><SelectTrigger className="w-full pl-9"><SelectValue /></SelectTrigger></FormControl></div><SelectContent><SelectItem value="EXCLUSIVE_OF_TAX">Exclusive of GST</SelectItem><SelectItem value="INCLUSIVE_OF_TAX">Inclusive of GST</SelectItem></SelectContent></Select><FormMessage /></FormItem>} />}
      </div>
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          <X className="w-4 h-4" />
          Cancel
        </Button>
        <Button type="submit" disabled={isPending || !form.formState.isDirty}>
          {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {isPending ? "Saving…" : "Save Changes"}
        </Button>
      </div>
    </form></Form>;
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-7">
        {/* Section 1: Project Identity */}
        <section className="space-y-4">
          <FormSectionHeader
            title="Project Identity"
            description={
              isEdit
                ? "Core project name and linked deal context."
                : "Link a CRM deal to auto-fill client and contract details."
            }
          />

          <div className="grid grid-cols-1 gap-4">
            {!isEdit && (
              <FormField
                control={form.control}
                name="dealId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>Linked Deal</FormLabel>
                    <Select
                      value={field.value || ""}
                      onValueChange={handleDealSelect}
                    >
                      <div className="relative flex items-center w-full group">
                        <FieldIcon iconName="deals" />
                        <FormControl>
                          <SelectTrigger className="w-full pl-9">
                            <SelectValue placeholder="Select a deal" />
                          </SelectTrigger>
                        </FormControl>
                      </div>
                      <SelectContent>
                        {deals.map((deal) => (
                          <SelectItem key={deal.id} value={deal.id}>
                            {deal.name || deal.title || deal.id}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Selecting a deal will automatically populate project name, company, contact, and contract value if available.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>Project Name</FormLabel>
                  <div className="relative flex items-center w-full group">
                    <FieldIcon iconName="modules" />
                    <FormControl>
                      <Input placeholder="Enter project name" className="pl-9" {...field} />
                    </FormControl>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>

        {/* Section 2: Client & Ownership */}
        <section className="space-y-4 border-t border-border/70 pt-6">
          <FormSectionHeader
            title="Client & Ownership"
            description="Associate the client organization, primary contact, and internal owner."
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField
              control={form.control}
              name="companyId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Company</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <div className="relative flex items-center w-full group">
                      <FieldIcon iconName="companies" />
                      <FormControl>
                        <SelectTrigger className="w-full pl-9">
                          <SelectValue placeholder="None" />
                        </SelectTrigger>
                      </FormControl>
                    </div>
                    <SelectContent>
                      <SelectItem value={NONE_VALUE}>None</SelectItem>
                      {companies.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="customerId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contact / Customer</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <div className="relative flex items-center w-full group">
                      <FieldIcon iconName="user" />
                      <FormControl>
                        <SelectTrigger className="w-full pl-9">
                          <SelectValue placeholder="None" />
                        </SelectTrigger>
                      </FormControl>
                    </div>
                    <SelectContent>
                      <SelectItem value={NONE_VALUE}>None</SelectItem>
                      {customers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="ownerId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Project Owner</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <div className="relative flex items-center w-full group">
                      <FieldIcon iconName="employees" />
                      <FormControl>
                        <SelectTrigger className="w-full pl-9">
                          <SelectValue placeholder="Assign owner" />
                        </SelectTrigger>
                      </FormControl>
                    </div>
                    <SelectContent>
                      <SelectItem value={NONE_VALUE}>Unassigned</SelectItem>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.name || emp.email || emp.id}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>

        {/* Section 3: Timeline */}
        <section className="space-y-4 border-t border-border/70 pt-6">
          <FormSectionHeader
            title="Delivery Timeline"
            description="Set the planned kickoff date."
          />

          <div>
            <FormField
              control={form.control}
              name="startDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Start Date</FormLabel>
                  <FormControl>
                    <DateInput {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

          </div>
        </section>

        {/* Section 4: Contract & GST Terms */}
        {canEditFinancials && (
          <section className="space-y-4 border-t border-border/70 pt-6">
            <FormSectionHeader
              title="Contract & GST Terms"
              description="Define contract value and GST treatment for accurate billing and balance tracking."
            />

            {isClosed && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <Lock className="size-3.5 shrink-0" />
                <span>
                  Contract value and GST basis are locked because this project is closed. Reopen the project to edit financial terms.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="contractValue"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contract Value (INR)</FormLabel>
                    <div className="relative flex items-center w-full group">
                      <FieldIcon iconName="currency" />
                      <FormControl>
                        <Input
                          type="text"
                          inputMode="decimal"
                          placeholder="Enter contract value"
                          disabled={isClosed}
                          className="pl-9"
                          {...field}
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="taxBasis"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>GST Basis</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={isClosed}
                    >
                      <div className="relative flex items-center w-full group">
                        <FieldIcon iconName="invoices" />
                        <FormControl>
                          <SelectTrigger className="w-full pl-9">
                            <SelectValue placeholder="Select GST basis" />
                          </SelectTrigger>
                        </FormControl>
                      </div>
                      <SelectContent>
                        <SelectItem value="EXCLUSIVE_OF_TAX">
                          Exclusive of GST (GST billed on top)
                        </SelectItem>
                        <SelectItem value="INCLUSIVE_OF_TAX">
                          Inclusive of GST (GST included in contract)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </section>
        )}

        {/* Section 5: Scope & Description */}
        <section className="space-y-4 border-t border-border/70 pt-6">
          <FormSectionHeader
            title="Scope & Notes"
            description="Summarize deliverables, key assumptions, or handoff context."
          />

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <div className="relative flex w-full group">
                  <FieldIcon iconName="alignLeft" align="top" />
                  <FormControl>
                    <Textarea
                      rows={4}
                      placeholder="Scope summary, deliverables, or handoff notes"
                      className="pl-9"
                      {...field}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        </section>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-5 border-t border-border">
          {onCancel && (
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
          )}
          <FormSubmitButton
            iconName={isEdit ? "check" : "plus"}
            isDirty={isEdit ? form.formState.isDirty : true}
            isPending={isPending}
            loadingText={isEdit ? "Saving…" : "Creating…"}
            disabled={isPending}
          >
            {isEdit ? "Save Changes" : "Create Project"}
          </FormSubmitButton>
        </div>
      </form>
    </Form>
  );
}
