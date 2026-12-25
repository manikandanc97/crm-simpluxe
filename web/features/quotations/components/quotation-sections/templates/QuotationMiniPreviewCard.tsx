"use client";

import type { deriveQuotationThemeTokens, QuotationTemplateId } from "@/shared/lib/quotation-theme";

type ThemeTokens = ReturnType<typeof deriveQuotationThemeTokens>;

export function QuotationMiniPreviewCard({
  selectedTemplate,
  tokens,
  showCompanyLogo,
  effectivePreviewLogo,
  workspaceName,
  showQuoteNumber,
}: {
  selectedTemplate: QuotationTemplateId;
  tokens: ThemeTokens;
  showCompanyLogo: boolean;
  effectivePreviewLogo: string | null;
  workspaceName: string;
  showQuoteNumber: boolean;
}) {
  return (
    <div
      className="rounded-xl border border-border bg-white p-4 shadow-xs text-slate-900 space-y-3"
      aria-label="Live quotation theme preview"
    >
      <div
        className="flex items-start justify-between gap-3 pb-2.5"
        style={{
          borderBottom:
            selectedTemplate === "classic"
              ? `3px double ${tokens.accent}`
              : `2px solid ${tokens.accent}`,
        }}
      >
        <div className="min-w-0 flex items-center gap-2">
          {showCompanyLogo && effectivePreviewLogo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={effectivePreviewLogo}
              alt={workspaceName}
              className="max-h-7 max-w-28 object-contain"
            />
          ) : (
            <p className="text-sm font-bold tracking-tight truncate">{workspaceName}</p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p
            className="text-[9px] font-bold tracking-[0.06em]"
            style={{ color: tokens.accentText }}
          >
            Quotation
          </p>
          {showQuoteNumber && <p className="text-[11px] font-semibold">QT-1042</p>}
        </div>
      </div>

      <div
        className="rounded-md overflow-hidden border"
        style={{ borderColor: tokens.accentBorder }}
      >
        <div
          className="grid grid-cols-3 px-2.5 py-1.5 text-[9px] font-bold tracking-wide"
          style={{
            backgroundColor: tokens.accentSoft,
            color: "#111827",
            borderBottom: `1px solid ${tokens.accentBorder}`,
          }}
        >
          <span>Services</span>
          <span className="col-span-2">Description</span>
        </div>
        <div className="grid grid-cols-3 px-2.5 py-1.5 text-[10px] bg-white">
          <span className="font-semibold">Brand Website</span>
          <span className="col-span-2 text-slate-600">Design &amp; responsive development</span>
        </div>
        <div
          className="grid grid-cols-3 px-2.5 py-1.5 text-[10px]"
          style={{ backgroundColor: tokens.rowAlt }}
        >
          <span className="font-semibold">CMS Setup</span>
          <span className="col-span-2 text-slate-600">Content &amp; launch checklist</span>
        </div>
      </div>

      <div
        className="rounded-md px-3 py-2 flex items-center justify-between"
        style={{
          backgroundColor: tokens.totalBg,
          color: tokens.totalInk,
        }}
      >
        <span className="text-xs font-bold tracking-normal">Total Project Investment</span>
        <span className="text-sm font-bold tabular-nums">₹1,25,000</span>
      </div>
    </div>
  );
}
