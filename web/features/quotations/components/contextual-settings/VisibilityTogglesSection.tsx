"use client";

import { Eye } from "lucide-react";
import { Switch } from "@/shared/ui/switch";

export interface VisibilityItem {
  key: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function VisibilityTogglesSection({
  items,
  canEdit,
}: {
  items: VisibilityItem[];
  canEdit: boolean;
}) {
  return (
    <section className="space-y-2.5">
      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
        <Eye className="size-3.5" />
        Show / Hide on Quotation
      </h3>

      <div className="rounded-xl border border-border bg-card divide-y divide-border/50">
        {items.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-3 px-3.5 py-2"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground leading-tight">
                {item.label}
              </p>
              <p className="crm-type-caption text-muted-foreground leading-tight mt-0.5">
                {item.description}
              </p>
            </div>
            <Switch
              checked={item.checked}
              disabled={!canEdit}
              onCheckedChange={item.onChange}
              aria-label={`Show ${item.label}`}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
