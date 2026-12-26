"use client";

import { useFormContext } from "react-hook-form";
import { cn } from "@/shared/lib/utils";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import type { QuoteValues } from "./quote-form-helpers";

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
