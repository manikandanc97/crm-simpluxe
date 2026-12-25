"use client";

import {
  BriefcaseBusiness,
  Building2,
  Calendar,
  CalendarClock,
  Factory,
  Hash,
  Mail,
  Phone,
  Receipt,
  User,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import type { QuotationProjectItem, QuotationType } from "@/shared/types/quotation";
import { Badge } from "@/shared/ui/badge";
import { scaled } from "@/shared/validations/quotation";
import { formatDisplayDate } from "./quotation-detail-helpers";

function DetailRow({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon: typeof Building2;
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40 text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd
          className={cn(
            "mt-0.5 text-sm font-medium text-foreground break-words",
            mono && "tabular-nums"
          )}
        >
          {value}
        </dd>
      </div>
    </div>
  );
}

export function QuotationDetailSidebar({
  quote,
  projects,
  isMultiProject,
  currency,
  subtotal,
  discount,
  tax,
  displayTotalPaise,
  contactName,
  contactEmail,
  contactPhone,
  formattedQuotationDate,
  money,
}: {
  quote: QuotationType;
  projects: QuotationProjectItem[];
  isMultiProject: boolean;
  currency: string;
  subtotal: bigint;
  discount: number;
  tax: number;
  displayTotalPaise: bigint;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  formattedQuotationDate: string;
  money: (paise: bigint) => string;
}) {
  return (
    <div className="space-y-6 lg:sticky lg:top-6">
      {/* Pricing Summary */}
      <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/20 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-semibold text-foreground">Pricing Summary</h2>
          </div>
          <span className="font-mono text-xs font-medium text-muted-foreground">
            {currency}
          </span>
        </div>
        <div className="p-5 space-y-4">
          <dl className="space-y-2.5 text-sm">
            {isMultiProject &&
              projects.map((project, pIdx) => (
                <div
                  key={project.id || pIdx}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <dt className="truncate text-muted-foreground">
                    {project.name || `Project ${pIdx + 1}`}
                  </dt>
                  <dd className="shrink-0 font-medium text-foreground/85 tabular-nums">
                    {money(scaled(project.amount))}
                  </dd>
                </div>
              ))}
            {isMultiProject && <div className="border-t border-border/60 pt-2.5" />}
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {money(subtotal > BigInt(0) ? subtotal : displayTotalPaise)}
              </dd>
            </div>
            {discount > 0 && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Discount</dt>
                <dd className="font-medium text-success tabular-nums">
                  −{money(scaled(discount))}
                </dd>
              </div>
            )}
            {tax > 0 && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">GST / Tax</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {money(scaled(tax))}
                </dd>
              </div>
            )}
          </dl>

          <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Total Amount
              </span>
              <span className="font-display text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {money(displayTotalPaise)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Customer & Quotation Details */}
      <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-border bg-muted/20 px-5 py-3.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold text-foreground">Customer &amp; Details</h2>
        </div>
        <dl className="p-5 space-y-4">
          <DetailRow
            icon={Building2}
            label="Customer / Company"
            value={quote.client || "—"}
          />
          {contactName && (
            <DetailRow icon={User} label="Contact Name" value={contactName} />
          )}
          {contactEmail && (
            <DetailRow
              icon={Mail}
              label="Email"
              value={
                <a
                  href={`mailto:${contactEmail}`}
                  className="text-foreground transition-colors hover:text-primary hover:underline"
                >
                  {contactEmail}
                </a>
              }
            />
          )}
          {contactPhone && (
            <DetailRow
              icon={Phone}
              label="Phone Number (internal)"
              value={
                <a
                  href={`tel:${contactPhone}`}
                  className="text-foreground transition-colors hover:text-primary hover:underline"
                >
                  {contactPhone}
                </a>
              }
              mono
            />
          )}
          {quote.industry && (
            <DetailRow
              icon={Factory}
              label="Industry (internal)"
              value={quote.industry}
            />
          )}
          <div className="border-t border-border/70 pt-4 space-y-4">
            <DetailRow
              icon={Calendar}
              label="Quotation Date"
              value={formattedQuotationDate}
              mono
            />
            <DetailRow
              icon={CalendarClock}
              label="Valid Until"
              value={
                quote.validTillValue
                  ? formatDisplayDate(quote.validTillValue)
                  : quote.validTill || "No expiry"
              }
              mono={Boolean(quote.validTillValue)}
            />
            {quote.dealName && (
              <DetailRow
                icon={BriefcaseBusiness}
                label="Linked Deal"
                value={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <span>{quote.dealName}</span>
                    {quote.dealStage && (
                      <Badge
                        variant="outline"
                        className="border-border/80 bg-muted/40 text-xs font-medium text-muted-foreground"
                      >
                        {quote.dealStage}
                      </Badge>
                    )}
                  </span>
                }
              />
            )}
            {(quote.revisionNumber ?? 1) > 1 && (
              <DetailRow
                icon={Hash}
                label="Revision"
                value={`Revision ${quote.revisionNumber}`}
                mono
              />
            )}
          </div>
        </dl>
      </section>
    </div>
  );
}
