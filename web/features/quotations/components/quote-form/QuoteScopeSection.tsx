"use client";

import { Layers, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import type { Control, FieldArrayWithId } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { FormControl, FormField, FormItem, FormLabel } from "@/shared/ui/form";
import { Skeleton } from "@/shared/ui/skeleton";
import { Switch } from "@/shared/ui/switch";
import type { QuoteValues } from "./quote-form-helpers";

const ScopeSectionBlock = dynamic(
  () =>
    import("./ScopeSectionBlock").then((mod) => ({
      default: mod.ScopeSectionBlock,
    })),
  {
    loading: () => (
      <div
        className="space-y-3 rounded-lg border border-border bg-muted/15 p-4"
        aria-busy="true"
      >
        <span role="status" className="sr-only">
          Loading scope section
        </span>
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-16 w-full" />
      </div>
    ),
  }
);

interface QuoteScopeSectionProps {
  hidden: boolean;
  active: boolean;
  control: Control<QuoteValues>;
  isMultiProject: boolean;
  scopeEnabled: boolean;
  scopeSectionFields: FieldArrayWithId<QuoteValues, "commonScope.sections", "id">[];
  onEnableDefaultSection: () => void;
  onAddSection: () => void;
  onRemoveSection: (index: number) => void;
}

export function QuoteScopeSection({
  hidden,
  active,
  control,
  isMultiProject,
  scopeEnabled,
  scopeSectionFields,
  onEnableDefaultSection,
  onAddSection,
  onRemoveSection,
}: QuoteScopeSectionProps) {
  return (
    <section
      hidden={hidden}
      className="rounded-xl border border-border bg-card shadow-xs"
      aria-labelledby="common-scope-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
            <Layers className="size-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="common-scope-heading"
              tabIndex={-1}
              className="scroll-mt-8 text-sm font-semibold text-foreground sm:text-base"
            >
              Additional Scope
            </h2>
            <p className="text-xs text-muted-foreground truncate">
              {isMultiProject
                ? "Applies to all included projects."
                : "Shared delivery and handover details."}
            </p>
          </div>
        </div>
        <FormField
          control={control}
          name="commonScope.enabled"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2 space-y-0">
              <FormLabel className="text-xs font-medium text-muted-foreground cursor-pointer">
                {field.value ? "Included" : "Excluded"}
              </FormLabel>
              <FormControl>
                <Switch
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked);
                    if (checked && scopeSectionFields.length === 0) {
                      onEnableDefaultSection();
                    }
                  }}
                />
              </FormControl>
            </FormItem>
          )}
        />
      </div>

      {active && scopeEnabled && (
        <div className="space-y-4 p-4 sm:p-6">
          {scopeSectionFields.map((sectionField, sectionIndex) => (
            <ScopeSectionBlock
              key={sectionField.id}
              sectionIndex={sectionIndex}
              onRemove={() => onRemoveSection(sectionIndex)}
            />
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full border-dashed border-border bg-muted/15 text-foreground hover:border-foreground/30 hover:bg-muted/40"
            disabled={scopeSectionFields.length >= 30}
            onClick={onAddSection}
          >
            <Plus className="size-3.5" />
            Add section
          </Button>
        </div>
      )}
    </section>
  );
}
