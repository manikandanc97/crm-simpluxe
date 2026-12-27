"use client";

import { AlertTriangle, Calculator, CheckCircle2, SplitSquareHorizontal } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { formatQuotationMoney } from "@/shared/validations/quotation";
import { MoneyField } from "./QuoteFormFields";
import { QUOTE_CURRENCY } from "./quote-form-helpers";

interface ProjectAllocation {
  id: string;
  finalPaise: bigint;
}

export function QuotePricingSidebar({
  projectCountLabel,
  isMultiProject,
  subtotal,
  discountPaise,
  taxPaise,
  total,
  allocations,
  watchedProjects,
  leadBudget = 0,
  zeroAmountCount = 0,
  onSplitLeadBudget,
}: {
  projectCountLabel: string;
  isMultiProject: boolean;
  subtotal: bigint;
  discountPaise: bigint;
  taxPaise: bigint;
  total: bigint;
  allocations: ProjectAllocation[];
  watchedProjects: Array<{ name?: string } | undefined>;
  leadBudget?: number;
  zeroAmountCount?: number;
  onSplitLeadBudget?: () => void;
}) {
  const formattedTotal = formatQuotationMoney(total, QUOTE_CURRENCY);
  const dotIndex = formattedTotal.lastIndexOf(".");
  const leadBudgetPaise = leadBudget > 0 ? BigInt(Math.round(leadBudget * 100)) : BigInt(0);
  const remainingPaise = leadBudgetPaise - subtotal;
  const isBudgetMatched = leadBudgetPaise > BigInt(0) && remainingPaise === BigInt(0);
  const isBudgetOver = leadBudgetPaise > BigInt(0) && remainingPaise < BigInt(0);

  return (
    <aside className="xl:col-span-4 xl:sticky xl:top-5">
      <section className="rounded-xl border border-border bg-card shadow-xs" aria-labelledby="pricing">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
              <Calculator className="size-4" />
            </div>
            <div className="min-w-0">
              <h2 id="pricing" tabIndex={-1} className="text-sm font-semibold text-foreground sm:text-base">
                Pricing summary
              </h2>
              <p className="text-xs text-muted-foreground">Live calculation</p>
            </div>
          </div>
          <Badge variant="outline" className="border-border bg-muted/40 crm-type-overline font-semibold uppercase tracking-wider text-muted-foreground">
            {QUOTE_CURRENCY}
          </Badge>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/30 px-3 py-2.5 text-sm">
            <span className="text-muted-foreground">
              Subtotal ({projectCountLabel})
            </span>
            <span className="font-medium tabular-nums text-foreground">
              {formatQuotationMoney(subtotal, QUOTE_CURRENCY)}
            </span>
          </div>

          {leadBudgetPaise > BigInt(0) && (
            <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-muted-foreground">Lead budget</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {formatQuotationMoney(leadBudgetPaise, QUOTE_CURRENCY)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                {isBudgetMatched ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                    Budget matched
                  </span>
                ) : (
                  <span
                    className={
                      isBudgetOver
                        ? "inline-flex items-center gap-1 font-medium text-destructive"
                        : "inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400"
                    }
                  >
                    <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                    {isBudgetOver
                      ? `Over by ${formatQuotationMoney(-remainingPaise, QUOTE_CURRENCY)}`
                      : `Remaining ${formatQuotationMoney(remainingPaise, QUOTE_CURRENCY)}`}
                  </span>
                )}
                {isMultiProject && onSplitLeadBudget && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="h-6 gap-1 px-2 crm-type-caption"
                    onClick={onSplitLeadBudget}
                  >
                    <SplitSquareHorizontal className="size-3" aria-hidden="true" />
                    Split evenly
                  </Button>
                )}
              </div>
            </div>
          )}

          {isMultiProject && zeroAmountCount > 0 && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <p>
                {zeroAmountCount}{" "}
                {zeroAmountCount === 1 ? "project is" : "projects are"} set to ₹0.
                Enter a value for each project before sending.
              </p>
            </div>
          )}

          <div className="space-y-3.5">
            <MoneyField name="discount" label="Discount (INR, optional)" prefix="₹" />
            <MoneyField name="tax" label="GST / tax (INR, optional)" prefix="₹" />
          </div>

          {isMultiProject && (discountPaise > BigInt(0) || taxPaise > BigInt(0)) && (
            <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-3 text-xs">
              <p className="font-medium text-muted-foreground">Allocated project values</p>
              {allocations.map((alloc, i) => (
                <div key={alloc.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-foreground">
                    {watchedProjects[i]?.name?.trim() || `Project ${i + 1}`}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums text-foreground">
                    {formatQuotationMoney(alloc.finalPaise, QUOTE_CURRENCY)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-primary/20 bg-primary/10 p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="crm-type-caption font-semibold uppercase tracking-widest text-primary">
                  Total Investment
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-0.5 text-[10px] font-semibold text-primary ring-1 ring-primary/15">
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                  {taxPaise > BigInt(0) && discountPaise > BigInt(0)
                    ? "Net Total"
                    : taxPaise > BigInt(0)
                      ? "Incl. GST"
                      : discountPaise > BigInt(0)
                        ? "Discounted"
                        : "Ready"}
                </span>
              </div>

              <output className="flex items-baseline gap-0.5 tabular-nums" aria-live="polite">
                {dotIndex === -1 ? (
                  <span className="text-3xl font-bold tracking-tight text-primary">
                    {formattedTotal}
                  </span>
                ) : (
                  <>
                    <span className="text-3xl font-bold tracking-tight text-primary">
                      {formattedTotal.slice(0, dotIndex)}
                    </span>
                    <span className="text-lg font-semibold text-primary/60">
                      {formattedTotal.slice(dotIndex)}
                    </span>
                  </>
                )}
              </output>

              <div className="flex items-center justify-between gap-3 border-t border-primary/15 pt-2.5 crm-type-caption text-primary/75">
                <span className="truncate tabular-nums">
                  {projectCountLabel}
                  {discountPaise > BigInt(0)
                    ? ` · −${formatQuotationMoney(discountPaise, QUOTE_CURRENCY)}`
                    : ""}
                  {taxPaise > BigInt(0)
                    ? ` · +${formatQuotationMoney(taxPaise, QUOTE_CURRENCY)} tax`
                    : ""}
                </span>
                <span className="shrink-0 font-mono font-semibold uppercase tracking-wider text-primary">
                  {QUOTE_CURRENCY}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </aside>
  );
}
