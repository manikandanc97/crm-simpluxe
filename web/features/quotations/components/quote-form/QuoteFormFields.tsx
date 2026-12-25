"use client";

import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { FieldIcon } from "@/shared/components/form-fields";
import {
  INDUSTRY_OPTIONS,
  OTHER_INDUSTRY_OPTION,
  isPresetIndustry,
} from "@/shared/constants/industries";
import { cn } from "@/shared/lib/utils";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import type { QuoteValues } from "./quote-form-helpers";

export function IndustryField() {
  const { control, setValue } = useFormContext<QuoteValues>();
  const industryValue = useWatch({ control, name: "industry" }) ?? "";
  const [manualOther, setManualOther] = useState(false);

  const trimmedIndustry = industryValue.trim();
  const isCustomValue = Boolean(trimmedIndustry) && !isPresetIndustry(trimmedIndustry);
  const isCustom = manualOther || isCustomValue;

  const selectValue = isCustom
    ? OTHER_INDUSTRY_OPTION
    : isPresetIndustry(trimmedIndustry)
      ? trimmedIndustry
      : "";

  return (
    <FormField
      control={control}
      name="industry"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Industry (optional)</FormLabel>
          <Select
            value={selectValue}
            onValueChange={(next) => {
              if (next === OTHER_INDUSTRY_OPTION) {
                setManualOther(true);
                if (isPresetIndustry(field.value)) {
                  setValue("industry", "", { shouldDirty: true, shouldValidate: true });
                }
              } else {
                setManualOther(false);
                field.onChange(next);
              }
            }}
          >
            <div className="relative flex items-center w-full group">
              <FieldIcon iconName="industry" />
              <FormControl>
                <SelectTrigger
                  className="w-full bg-background pl-9"
                  ref={field.ref}
                  onBlur={field.onBlur}
                >
                  <SelectValue placeholder="Select industry" />
                </SelectTrigger>
              </FormControl>
            </div>
            <SelectContent className="max-h-72">
              {INDUSTRY_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isCustom && (
            <div className="mt-2">
              <Input
                value={field.value ?? ""}
                onChange={(event) => field.onChange(event.target.value)}
                onBlur={field.onBlur}
                placeholder="Type custom industry"
                aria-label="Custom industry"
                className="bg-background"
                maxLength={150}
                autoFocus
              />
            </div>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function MoneyField({
  name,
  label,
  prefix,
  required = false,
}: {
  name: "discount" | "tax" | `projects.${number}.amount`;
  label: string;
  prefix?: string;
  required?: boolean;
}) {
  const { control } = useFormContext<QuoteValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel required={required}>{label}</FormLabel>
          <div className="relative">
            {prefix && (
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                {prefix}
              </span>
            )}
            <FormControl>
              <Input
                {...field}
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={field.value || ""}
                className={cn("bg-background tabular-nums", prefix && "pl-7")}
                onChange={(event) => {
                  const val = event.target.value;
                  field.onChange(val === "" ? 0 : Number(val));
                }}
              />
            </FormControl>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
