"use client";

import React from "react";
import { Globe, Mail, Phone } from "lucide-react";
import {
  deriveQuotationThemeTokens,
  type QuotationTemplateId,
} from "@/shared/lib/quotation-theme";

export interface QuotationLivePreviewProps {
  template: QuotationTemplateId;
  accentColor: string;
  logo: string | null;
  companyName: string;
  companyAddress?: string;
  companyGstin?: string;
  companyWebsite?: string;
  companyEmail?: string;
  companyPhone?: string;
  showQuoteNumber: boolean;
  showCompanyLogo: boolean;
  showCompanyAddress: boolean;
  showGSTIN: boolean;
  showAuthorizedSignatory: boolean;
  showPageNumber: boolean;
  showGeneratedDate: boolean;
  showQrCode: boolean;
}

/**
 * Simple inline QR matrix graphic for live settings preview only.
 * Actual issued quotations render a cryptographic verification QR from the server.
 */
function SampleQrIcon({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 29 29"
      className="size-11 shrink-0 rounded-xs border border-slate-200 bg-white p-0.5"
      aria-hidden="true"
    >
      {/* Top-left finder */}
      <rect x="1" y="1" width="7" height="7" fill={color} />
      <rect x="2" y="2" width="5" height="5" fill="#ffffff" />
      <rect x="3" y="3" width="3" height="3" fill={color} />
      {/* Top-right finder */}
      <rect x="21" y="1" width="7" height="7" fill={color} />
      <rect x="22" y="2" width="5" height="5" fill="#ffffff" />
      <rect x="23" y="3" width="3" height="3" fill={color} />
      {/* Bottom-left finder */}
      <rect x="1" y="21" width="7" height="7" fill={color} />
      <rect x="2" y="22" width="5" height="5" fill="#ffffff" />
      <rect x="3" y="23" width="3" height="3" fill={color} />
      {/* Data modules */}
      <rect x="10" y="2" width="2" height="2" fill={color} />
      <rect x="14" y="2" width="2" height="2" fill={color} />
      <rect x="18" y="2" width="2" height="2" fill={color} />
      <rect x="10" y="6" width="2" height="2" fill={color} />
      <rect x="16" y="6" width="2" height="2" fill={color} />
      <rect x="2" y="10" width="2" height="2" fill={color} />
      <rect x="6" y="10" width="2" height="2" fill={color} />
      <rect x="10" y="10" width="4" height="2" fill={color} />
      <rect x="16" y="10" width="2" height="4" fill={color} />
      <rect x="20" y="10" width="4" height="2" fill={color} />
      <rect x="26" y="10" width="2" height="2" fill={color} />
      <rect x="2" y="14" width="2" height="4" fill={color} />
      <rect x="8" y="14" width="2" height="2" fill={color} />
      <rect x="12" y="14" width="2" height="2" fill={color} />
      <rect x="20" y="14" width="2" height="2" fill={color} />
      <rect x="24" y="14" width="4" height="2" fill={color} />
      <rect x="10" y="18" width="2" height="4" fill={color} />
      <rect x="14" y="18" width="4" height="2" fill={color} />
      <rect x="20" y="18" width="2" height="2" fill={color} />
      <rect x="24" y="18" width="2" height="4" fill={color} />
      <rect x="14" y="22" width="2" height="2" fill={color} />
      <rect x="18" y="22" width="4" height="2" fill={color} />
      <rect x="26" y="22" width="2" height="2" fill={color} />
      <rect x="10" y="26" width="4" height="2" fill={color} />
      <rect x="16" y="26" width="2" height="2" fill={color} />
      <rect x="20" y="26" width="2" height="2" fill={color} />
      <rect x="24" y="26" width="4" height="2" fill={color} />
    </svg>
  );
}

export function QuotationLivePreview({
  template,
  accentColor,
  logo,
  companyName,
  companyAddress,
  companyGstin,
  companyWebsite,
  companyEmail,
  companyPhone,
  showQuoteNumber,
  showCompanyLogo,
  showCompanyAddress,
  showGSTIN,
  showAuthorizedSignatory,
  showPageNumber,
  showGeneratedDate,
  showQrCode,
}: QuotationLivePreviewProps) {
  const tokens = deriveQuotationThemeTokens(accentColor);
  const isClassic = template === "classic";
  const isCompact = template === "compact";

  const displayAddress = companyAddress?.trim() || "123 Business Park, Anna Nagar, Chennai";
  const displayGstin = companyGstin?.trim() || "33AABCU9603R1ZM";
  const todayLabel = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  const showFooter =
    Boolean(companyWebsite || companyEmail || companyPhone) ||
    showGeneratedDate ||
    showPageNumber;

  return (
    <div
      aria-label="Live quotation preview"
      className="w-full rounded-xl border border-border bg-white text-slate-900 shadow-sm overflow-hidden"
    >
      <div
        className={isCompact ? "p-4 space-y-3 crm-type-caption" : "p-5 sm:p-6 space-y-4 text-xs"}
      >
        {/* Header */}
        <header
          className="flex items-start justify-between gap-4 pb-3"
          style={{
            borderBottom: isClassic
              ? `3px double ${tokens.accent}`
              : `2px solid ${tokens.accent}`,
          }}
        >
          <div className="min-w-0 space-y-0.5">
            {showCompanyLogo && logo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={logo}
                alt={companyName}
                className="max-h-9 max-w-36 object-contain mb-1"
              />
            ) : (
              <p className="text-sm font-bold tracking-tight text-slate-900 truncate">
                {companyName}
              </p>
            )}
            {showCompanyAddress && (
              <p className="text-[10px] leading-snug text-slate-500 max-w-56">
                {displayAddress}
              </p>
            )}
            {showGSTIN && (
              <p className="text-[10px] text-slate-500 font-medium">
                GSTIN: {displayGstin}
              </p>
            )}
          </div>

          <div className="text-right shrink-0 space-y-0.5">
            <p
              className="crm-type-overline font-bold uppercase tracking-wider"
              style={{ color: tokens.accentText }}
            >
              Quotation
            </p>
            {showQuoteNumber && (
              <p className="text-xs font-bold text-slate-900 tabular-nums">
                QT-1042
              </p>
            )}
            <p className="text-[10px] text-slate-500">{todayLabel}</p>
          </div>
        </header>

        {/* Scope Title */}
        <section className={isCompact ? "space-y-0.5" : "space-y-1"}>
          <p
            className="text-[9px] font-bold uppercase tracking-widest"
            style={{ color: tokens.accentText }}
          >
            01 / Project Scope
          </p>
          <h3 className={isCompact ? "text-sm font-bold text-slate-900" : "text-base font-bold text-slate-900"}>
            Brand Website &amp; CRM Setup
          </h3>
        </section>

        {/* Sample Services Table */}
        <section
          className={`overflow-hidden border ${isClassic ? "rounded-none" : "rounded-lg"}`}
          style={{ borderColor: tokens.accentBorder }}
        >
          <div
            className={`grid grid-cols-3 font-bold text-[10px] text-slate-900 ${
              isCompact ? "px-2.5 py-1" : "px-3 py-1.5"
            }`}
            style={{
              backgroundColor: tokens.accentSoft,
              borderBottom: `1px solid ${tokens.accentBorder}`,
            }}
          >
            <span>Service</span>
            <span className="col-span-2">Deliverables</span>
          </div>

          <div className="divide-y divide-slate-100">
            <div
              className={`grid grid-cols-3 text-[10px] bg-white ${
                isCompact ? "px-2.5 py-1.5" : "px-3 py-2"
              }`}
            >
              <span className="font-semibold text-slate-800">UI Design</span>
              <span className="col-span-2 text-slate-500">
                Responsive web design &amp; component library
              </span>
            </div>
            <div
              className={`grid grid-cols-3 text-[10px] ${
                isCompact ? "px-2.5 py-1.5" : "px-3 py-2"
              }`}
              style={{ backgroundColor: tokens.rowAlt }}
            >
              <span className="font-semibold text-slate-800">Development</span>
              <span className="col-span-2 text-slate-500">
                Next.js build, CMS integration &amp; launch
              </span>
            </div>
          </div>
        </section>

        {/* Total Box */}
        <section
          className={`flex items-center justify-between ${
            isClassic
              ? "rounded-none px-3 py-2 border"
              : isCompact
                ? "rounded-md px-3 py-2"
                : "rounded-lg px-3.5 py-2.5"
          }`}
          style={{
            backgroundColor: tokens.totalBg,
            color: tokens.totalInk,
            borderColor: isClassic ? tokens.accent : undefined,
          }}
        >
          <span className="crm-type-caption font-semibold">Total Project Investment</span>
          <span className="text-sm font-bold tabular-nums">₹1,25,000</span>
        </section>

        {/* Authorized Signatory */}
        {showAuthorizedSignatory && (
          <section className="grid grid-cols-2 gap-6 pt-3">
            <div>
              <div className="h-5 border-b border-slate-300" />
              <p className="text-[9px] font-semibold text-slate-700 mt-1">
                Authorized Signatory
              </p>
              <p className="text-[9px] text-slate-400 truncate">{companyName}</p>
            </div>
            <div>
              <div className="h-5 border-b border-slate-300" />
              <p className="text-[9px] font-semibold text-slate-700 mt-1">
                Client Acceptance
              </p>
              <p className="text-[9px] text-slate-400 truncate">Acme Corporation</p>
            </div>
          </section>
        )}

        {/* Footer */}
        {showFooter && (
          <footer className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[9px] text-slate-500">
            <div className="flex flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              {companyWebsite && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Globe className="size-2.5 shrink-0 opacity-70" aria-hidden="true" />
                  <span>{companyWebsite}</span>
                </span>
              )}
              {companyPhone && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
                  <Phone className="size-2.5 shrink-0 opacity-70" aria-hidden="true" />
                  <span>{companyPhone}</span>
                </span>
              )}
              {companyEmail && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Mail className="size-2.5 shrink-0 opacity-70" aria-hidden="true" />
                  <span>{companyEmail}</span>
                </span>
              )}
              {showGeneratedDate && (
                <span className="text-slate-400">Generated {todayLabel}</span>
              )}
            </div>
            {showPageNumber && (
              <span className="font-medium text-slate-500 ml-auto">Page 1 of 1</span>
            )}
          </footer>
        )}

        {/* Verification QR Code */}
        {showQrCode && (
          <div className="pt-2.5 border-t border-dashed border-slate-200 flex items-center gap-3">
            <SampleQrIcon color="#111827" />
            <div className="space-y-0.5 min-w-0">
              <p className="text-[10px] font-semibold text-slate-700">
                Scan to verify authenticity
              </p>
              <p className="text-[9px] text-slate-400">
                {showQuoteNumber ? "QT-1042 · " : ""}Verified digital document
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
