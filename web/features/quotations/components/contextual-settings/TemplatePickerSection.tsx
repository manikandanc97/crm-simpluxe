"use client";

import { Check, RotateCcw } from "lucide-react";
import type { QuotationTemplateId } from "@/shared/lib/quotation-theme";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { TEMPLATES } from "../../constants/quotation-settings.constants";

export function TemplatePickerSection({
  selectedTemplate,
  canEdit,
  onSelectTemplate,
  onReset,
}: {
  selectedTemplate: QuotationTemplateId;
  canEdit: boolean;
  onSelectTemplate: (template: QuotationTemplateId) => void;
  onReset: () => void;
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Template
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!canEdit}
          onClick={onReset}
          className="h-6 px-2 crm-type-caption gap-1 text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="size-3" />
          Reset
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {TEMPLATES.map((tmpl) => {
          const isSelected = selectedTemplate === tmpl.id;
          const shortName =
            tmpl.id === "modern"
              ? "Modern"
              : tmpl.id === "classic"
                ? "Classic"
                : "Compact";
          return (
            <button
              key={tmpl.id}
              type="button"
              disabled={!canEdit}
              onClick={() => onSelectTemplate(tmpl.id as QuotationTemplateId)}
              className={cn(
                "relative rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-foreground hover:bg-muted/40"
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold">{shortName}</span>
                {isSelected && <Check className="size-3.5 shrink-0" />}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
