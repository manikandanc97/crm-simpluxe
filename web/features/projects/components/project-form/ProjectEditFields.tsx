"use client";

import { Check, Loader2, X } from "lucide-react";
import { useFormContext } from "react-hook-form";
import { FieldIcon } from "@/shared/components/form-fields";
import { PROJECT_WORK_TYPES } from "@/shared/constants/project-work-types";
import type { ProjectRecord } from "@/shared/types/project";
import { Button } from "@/shared/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { useCurrency } from "@/shared/hooks/use-currency";
import { Input } from "@/shared/ui/input";
import { ALLOWED_PROJECT_TRANSITIONS, PROJECT_STATUS_META } from "../../utils/project-display";
import { NONE_VALUE, type ProjectFormValues } from "./project-form-schema";

export function ProjectEditFields({
  project,
  canEditFinancials,
  canTransition,
  isClosed,
  isPending,
  onCancel,
}: {
  project: ProjectRecord;
  canEditFinancials: boolean;
  canTransition: boolean;
  isClosed: boolean;
  isPending: boolean;
  onCancel?: () => void;
}) {
  const form = useFormContext<ProjectFormValues>();
  const { currencySymbol } = useCurrency();
  const leadWorkType = project.deal?.lead?.serviceRequired?.trim() || "";
  const existingWork = project.description?.trim() || leadWorkType || "";
  const customWorkOptions = Array.from(
    new Set(
      [existingWork, leadWorkType].filter(
        (work) => work && !PROJECT_WORK_TYPES.some((preset) => preset === work)
      )
    )
  );

  return (
    <>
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
                  {customWorkOptions.map((work) => (
                    <SelectItem key={work} value={work} className="whitespace-pre-wrap wrap-anywhere">
                      {work}
                    </SelectItem>
                  ))}
                  {PROJECT_WORK_TYPES.map((work) => (
                    <SelectItem key={work} value={work}>
                      {work}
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
          name="status"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Status</FormLabel>
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={!canTransition || isClosed}
              >
                <div className="relative flex items-center w-full group">
                  <FieldIcon iconName="tag" />
                  <FormControl>
                    <SelectTrigger className="w-full pl-9">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                </div>
                <SelectContent>
                  <SelectItem value={project.status}>
                    {PROJECT_STATUS_META[project.status].label}
                  </SelectItem>
                  {ALLOWED_PROJECT_TRANSITIONS[project.status]
                    .filter((status) => status !== "CLOSED")
                    .map((status) => (
                      <SelectItem key={status} value={status}>
                        {PROJECT_STATUS_META[status].label}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        {canEditFinancials && (
          <FormField
            control={form.control}
            name="contractValue"
            render={({ field }) => (
              <FormItem className="sm:col-span-2 group">
                <FormLabel>Contract Value ({currencySymbol})</FormLabel>
                <div className="relative flex items-center w-full">
                  <FieldIcon iconName="currency" />
                  <FormControl>
                    <Input
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      disabled={isClosed}
                      className="pl-9 font-mono"
                      {...field}
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
        {canEditFinancials && (
          <FormField
            control={form.control}
            name="taxBasis"
            render={({ field }) => (
              <FormItem>
                <FormLabel>GST Basis</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={isClosed}
                >
                  <div className="relative flex items-center w-full group">
                    <FieldIcon iconName="invoices" />
                    <FormControl>
                      <SelectTrigger className="w-full pl-9">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                  </div>
                  <SelectContent>
                    <SelectItem value="EXCLUSIVE_OF_TAX">Exclusive of GST</SelectItem>
                    <SelectItem value="INCLUSIVE_OF_TAX">Inclusive of GST</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        )}
      </div>
      <div className="crm-modal-actions flex justify-end gap-3 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          <X className="w-4 h-4" />
          Cancel
        </Button>
        <Button type="submit" disabled={isPending || !form.formState.isDirty}>
          {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {isPending ? "Saving…" : "Save Changes"}
        </Button>
      </div>
    </>
  );
}
