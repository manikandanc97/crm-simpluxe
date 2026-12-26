"use client";

import React, { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useAuth } from "@/features/auth/components/auth-provider";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { AppIcon } from "@/shared/components/icons/icon-registry";
import { useCompanies, useCustomers, useDeals, useEmployees } from "@/shared/hooks/use-crm";
import {
  useCreateProject,
  useTransitionProjectStatus,
  useUpdateProject,
} from "@/shared/hooks/use-projects";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import type { ProjectRecord, ProjectStatus, ProjectTaxBasis } from "@/shared/types/project";
import { Button } from "@/shared/ui/button";
import { Form } from "@/shared/ui/form";
import { capitalizeWords } from "@/shared/utils/formatters";
import { toDateInputValue } from "../utils/project-display";
import { ProjectCreateSections } from "./project-form/ProjectCreateSections";
import { ProjectEditFields } from "./project-form/ProjectEditFields";
import {
  NONE_VALUE,
  projectFormSchema,
  type ProjectFormValues,
} from "./project-form/project-form-schema";

interface ProjectFormProps {
  project?: ProjectRecord | null;
  canEditFinancials?: boolean;
  onSuccess?: (project: ProjectRecord) => void;
  onCancel?: () => void;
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
          description:
            project.description?.trim() ||
            project.deal?.lead?.serviceRequired?.trim() ||
            "",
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
      description:
        project.description?.trim() ||
        project.deal?.lead?.serviceRequired?.trim() ||
        "",
      contractValue: project.contractValue ?? "",
      taxBasis: project.taxBasis,
      status: project.status,
      startDate: toDateInputValue(project.startDate),
    });
    if (canEditFinancials && project.taxBasis === "UNSPECIFIED") {
      form.setValue("taxBasis", "EXCLUSIVE_OF_TAX", { shouldDirty: true });
    }
  }, [project, form, canEditFinancials]);

  const isPending =
    createMutation.isPending || updateMutation.isPending || statusMutation.isPending;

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
        const normalizedContractValue = (values.contractValue ?? "").trim();
        const existingContractValue = (project.contractValue ?? "").trim();
        const contractValueChanged =
          canEditFinancials &&
          !isClosed &&
          normalizedContractValue !== existingContractValue &&
          !(normalizedContractValue === "" && existingContractValue === "0.00");
        const detailsChanged =
          (values.description?.trim() || "") !== (project.description ?? "") ||
          (canEditFinancials && values.taxBasis !== project.taxBasis) ||
          contractValueChanged;
        let updated = project;
        if (detailsChanged) {
          updated = await updateMutation.mutateAsync({
            description: values.description?.trim() || null,
            ...(canEditFinancials && !isClosed
              ? {
                  taxBasis: values.taxBasis as ProjectTaxBasis,
                  ...(contractValueChanged
                    ? { contractValue: normalizedContractValue || "0" }
                    : {}),
                }
              : {}),
          });
        }
        if (values.status !== project.status) {
          updated = await statusMutation.mutateAsync({
            status: values.status as ProjectStatus,
          });
        }
        onSuccess?.(updated);
      } else {
        const created = await createMutation.mutateAsync({
          dealId: values.dealId!.trim(),
          name: capitalizeWords(values.name),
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

  if (isEdit && project) {
    return (
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          <ProjectEditFields
            project={project}
            canEditFinancials={canEditFinancials}
            canTransition={canTransition}
            isClosed={isClosed}
            isPending={isPending}
            onCancel={onCancel}
          />
        </form>
      </Form>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-7">
        <ProjectCreateSections
          deals={deals}
          companies={companies}
          customers={customers}
          employees={employees}
          canEditFinancials={canEditFinancials}
          isClosed={isClosed}
          onDealSelect={handleDealSelect}
        />

        <div className="crm-modal-actions flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-5 border-t border-border">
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
            iconName="plus"
            isDirty={true}
            isPending={isPending}
            loadingText="Creating…"
            disabled={isPending}
          >
            Create Project
          </FormSubmitButton>
        </div>
      </form>
    </Form>
  );
}
