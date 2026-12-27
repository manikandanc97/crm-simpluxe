"use client";

import { AlertTriangle, Lock, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { CRMDeleteDialog } from "@/shared/components/crm/CRMDeleteDialog";
import { FieldIcon, FormTextarea } from "@/shared/components/form-fields";
import { PROJECT_WORK_TYPES } from "@/shared/constants/project-work-types";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { MoneyField } from "./QuoteFormFields";
import { hasServiceContent, makeService, type QuoteValues } from "./quote-form-helpers";

function ProjectNameSelect({
  index,
  disabled,
}: {
  index: number;
  disabled?: boolean;
}) {
  const { control } = useFormContext<QuoteValues>();

  return (
    <FormField
      control={control}
      name={`projects.${index}.name`}
      render={({ field }) => {
        const currentValue = field.value || "";
        const hasCustomValue =
          Boolean(currentValue) &&
          !PROJECT_WORK_TYPES.includes(currentValue as (typeof PROJECT_WORK_TYPES)[number]);

        return (
          <FormItem className="sm:col-span-8">
            <FormLabel required>Project name</FormLabel>
            <Select
              value={currentValue}
              disabled={disabled}
              onValueChange={field.onChange}
            >
              <div className="relative flex items-center w-full group">
                <FieldIcon iconName="modules" />
                <FormControl>
                  <SelectTrigger
                    ref={field.ref}
                    onBlur={field.onBlur}
                    className="w-full bg-background pl-9 font-normal"
                  >
                    <SelectValue placeholder="Select project type" />
                  </SelectTrigger>
                </FormControl>
              </div>
              <SelectContent>
                {hasCustomValue && (
                  <SelectItem value={currentValue}>{currentValue}</SelectItem>
                )}
                {PROJECT_WORK_TYPES.map((workType) => (
                  <SelectItem key={workType} value={workType}>
                    {workType}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

export function ProjectEditorBlock({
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
  const { control, getValues } = useFormContext<QuoteValues>();
  const [pendingRemoveServiceIndex, setPendingRemoveServiceIndex] = useState<number | null>(null);
  const projectAmount = useWatch({ control, name: `projects.${index}.amount` });
  const isZeroAmount = isMultiProject && !(Number(projectAmount) > 0);
  const {
    fields: serviceFields,
    append: appendService,
    remove: removeService,
  } = useFieldArray({ control, name: `projects.${index}.services` });

  const handleRequestRemoveService = (serviceIndex: number) => {
    const service = getValues(`projects.${index}.services.${serviceIndex}`);
    if (hasServiceContent(service)) {
      setPendingRemoveServiceIndex(serviceIndex);
    } else {
      removeService(serviceIndex);
    }
  };

  const pendingServiceName =
    pendingRemoveServiceIndex !== null
      ? getValues(`projects.${index}.services.${pendingRemoveServiceIndex}.name`)?.trim()
      : "";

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
              <span className="inline-flex h-5 items-center rounded-md border border-border bg-background px-1.5 font-mono crm-type-caption font-semibold tabular-nums text-muted-foreground">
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
        <ProjectNameSelect index={index} disabled={isLocked} />
        <div className="sm:col-span-4 space-y-1.5">
          <MoneyField
            name={`projects.${index}.amount`}
            label="Project total (INR)"
            prefix="₹"
            required
          />
          {isZeroAmount && (
            <p className="inline-flex items-center gap-1 crm-type-caption font-medium text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
              Enter a project amount
            </p>
          )}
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
          <span className="crm-type-caption font-medium text-muted-foreground tabular-nums">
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
                      <FormLabel className="crm-type-caption text-muted-foreground" required>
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
                      <FormLabel className="crm-type-caption text-muted-foreground">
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
                  onClick={() => handleRequestRemoveService(serviceIndex)}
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

      <CRMDeleteDialog
        isOpen={pendingRemoveServiceIndex !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRemoveServiceIndex(null);
        }}
        title="Remove service?"
        description={
          pendingServiceName
            ? `Are you sure you want to remove "${pendingServiceName}"? Any entered details will be lost.`
            : "This service has entered details. Are you sure you want to remove it?"
        }
        confirmLabel="Remove service"
        onConfirm={() => {
          if (pendingRemoveServiceIndex !== null) {
            removeService(pendingRemoveServiceIndex);
            setPendingRemoveServiceIndex(null);
          }
        }}
      />
    </fieldset>
  );
}
