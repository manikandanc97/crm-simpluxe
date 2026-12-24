"use client";

import React, { useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  LayoutTemplate,
  Loader2,
  Palette,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  SettingsSection,
  SettingsToggleRow,
} from "@/shared/components/crm/ContextualSettingsComponents";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  DEFAULT_QUOTATION_ACCENT,
  deriveQuotationThemeTokens,
  extractPaletteFromLogo,
  getReadableTextColor,
  isValidHexColor,
  type QuotationTemplateId,
} from "@/shared/lib/quotation-theme";
import { TEMPLATES } from "../../constants/quotation-settings.constants";

interface QuotationTemplatesSectionProps {
  selectedTemplate: QuotationTemplateId;
  setSelectedTemplate: (val: QuotationTemplateId) => void;
  accentColor: string;
  setAccentColor: (val: string) => void;
  quotationLogo: string | null;
  extractedPalette: string[];
  setExtractedPalette: (val: string[]) => void;
  workspaceName?: string;
  workspaceLogo?: string | null;
  canEdit?: boolean;
  isUploadingLogo?: boolean;
  isRemovingLogo?: boolean;
  onUploadLogo: (file: File, extractedColors: string[]) => Promise<void>;
  onRemoveLogo: () => Promise<void>;
  showQuoteNumber?: boolean;
  showCompanyLogo: boolean;
  setShowCompanyLogo: (val: boolean) => void;
  showCompanyAddress: boolean;
  setShowCompanyAddress: (val: boolean) => void;
  showGSTIN: boolean;
  setShowGSTIN: (val: boolean) => void;
  showAuthorizedSignatory: boolean;
  setShowAuthorizedSignatory: (val: boolean) => void;
  showPageNumber: boolean;
  setShowPageNumber: (val: boolean) => void;
  showGeneratedDate: boolean;
  setShowGeneratedDate: (val: boolean) => void;
  setHasChanges: (val: boolean) => void;
}

const ACCEPTED_LOGO_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
]);

export function QuotationTemplatesSection({
  selectedTemplate,
  setSelectedTemplate,
  accentColor,
  setAccentColor,
  quotationLogo,
  extractedPalette,
  setExtractedPalette,
  workspaceName = "Your Brand",
  workspaceLogo,
  canEdit = true,
  isUploadingLogo = false,
  isRemovingLogo = false,
  onUploadLogo,
  onRemoveLogo,
  showQuoteNumber = true,
  showCompanyLogo,
  setShowCompanyLogo,
  showCompanyAddress,
  setShowCompanyAddress,
  showGSTIN,
  setShowGSTIN,
  showAuthorizedSignatory,
  setShowAuthorizedSignatory,
  showPageNumber,
  setShowPageNumber,
  showGeneratedDate,
  setShowGeneratedDate,
  setHasChanges,
}: QuotationTemplatesSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [hexInput, setHexInput] = useState<string | null>(null);
  const hexDraft = hexInput ?? accentColor;

  const effectivePreviewLogo = quotationLogo || workspaceLogo || null;
  const tokens = deriveQuotationThemeTokens(accentColor);

  const handleFile = async (file: File) => {
    if (!ACCEPTED_LOGO_TYPES.has(file.type)) {
      toast.error("Please upload a PNG, JPG, WebP, or SVG logo.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo file size must be 5MB or smaller.");
      return;
    }

    setIsExtracting(true);
    let palette: string[] = [];
    try {
      palette = await extractPaletteFromLogo(file, 5);
    } catch {
      palette = [];
    } finally {
      setIsExtracting(false);
    }

    try {
      await onUploadLogo(file, palette);

      if (palette.length > 0) {
        setExtractedPalette(palette);
        setAccentColor(palette[0]);
        setHasChanges(true);
        toast.success("Theme colors extracted from your quotation logo");
      }
    } catch {
      // Error toast is already surfaced by the upload mutation.
    }
  };

  const handleReExtract = async () => {
    if (!effectivePreviewLogo) return;
    setIsExtracting(true);
    try {
      const palette = await extractPaletteFromLogo(effectivePreviewLogo, 5);
      if (palette.length === 0) {
        toast.info("Could not detect distinct colors from this logo. Pick a custom color below.");
        return;
      }
      setExtractedPalette(palette);
      setAccentColor(palette[0]);
      setHasChanges(true);
      toast.success("Extracted matching colors from logo");
    } catch {
      toast.error("Unable to read pixels from this logo image. Pick a color manually.");
    } finally {
      setIsExtracting(false);
    }
  };

  const handleHexChange = (raw: string) => {
    setHexInput(raw);
    const normalized = raw.startsWith("#") ? raw : `#${raw}`;
    if (isValidHexColor(normalized)) {
      setAccentColor(normalized.toLowerCase());
      setHexInput(null);
      setHasChanges(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Separate Quotation Logo & Brand Color Extraction */}
      <SettingsSection
        title="Quotation Brand Logo & Colors"
        description="Upload a dedicated logo for new quotations. Theme colors are automatically extracted from the logo to match your brand."
        icon={Palette}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = "";
          }}
        />

        {/* Upload Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (canEdit) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!canEdit || isUploadingLogo) return;
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          className={`rounded-xl border border-dashed p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isDragging
              ? "border-primary bg-primary/5"
              : "border-border bg-muted/20"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-14 w-24 rounded-lg border border-border bg-card flex items-center justify-center overflow-hidden shrink-0 px-2">
              {isUploadingLogo ? (
                <Loader2 className="size-4 animate-spin text-primary" />
              ) : quotationLogo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={quotationLogo}
                  alt="Quotation logo"
                  className="max-h-10 max-w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-0.5 text-muted-foreground">
                  <ImagePlus className="size-4" />
                  <span className="text-[10px]">No logo</span>
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">
                {quotationLogo ? "Custom quotation logo" : "Separate quotation logo"}
              </p>
              <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                {quotationLogo
                  ? "Used on all new quotations. Previous quotations keep their original logo."
                  : "PNG, JPG, WebP, or SVG (max 5MB). Changes apply to new quotations only."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={!canEdit || isUploadingLogo || isExtracting}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="size-3.5" />
              {quotationLogo ? "Change" : "Upload"}
            </Button>
            {quotationLogo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                disabled={!canEdit || isRemovingLogo || isUploadingLogo}
                onClick={() => void onRemoveLogo()}
              >
                {isRemovingLogo ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Trash2 className="size-3.5" />
                )}
                Remove
              </Button>
            )}
          </div>
        </div>

        {/* Auto-Extracted Palette & Custom Color Picker */}
        <div className="rounded-xl border border-border/70 bg-card p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-foreground">Brand Accent Color</p>
              <p className="text-[11px] text-muted-foreground">
                Extracted from your logo or fine-tuned manually with automatic readability contrast.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {effectivePreviewLogo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 text-[11px] px-2.5"
                  disabled={!canEdit || isExtracting}
                  onClick={() => void handleReExtract()}
                >
                  {isExtracting ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <Sparkles className="size-3" />
                  )}
                  Extract from logo
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-[11px] px-2"
                disabled={!canEdit || accentColor === DEFAULT_QUOTATION_ACCENT}
                onClick={() => {
                  setAccentColor(DEFAULT_QUOTATION_ACCENT);
                  setHasChanges(true);
                }}
              >
                <RotateCcw className="size-3" />
                Default
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Native color picker + hex input */}
            <div className="flex items-center gap-2">
              <label className="relative flex size-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-border shadow-xs">
                <input
                  type="color"
                  aria-label="Pick quotation brand color"
                  disabled={!canEdit}
                  value={isValidHexColor(accentColor) ? accentColor : DEFAULT_QUOTATION_ACCENT}
                  onChange={(e) => {
                    setAccentColor(e.target.value.toLowerCase());
                    setHasChanges(true);
                  }}
                  className="absolute -inset-2 size-12 cursor-pointer border-0 p-0"
                />
              </label>
              <Input
                aria-label="Brand accent hex color"
                disabled={!canEdit}
                value={hexDraft}
                onChange={(e) => handleHexChange(e.target.value)}
                onBlur={() => setHexInput(null)}
                placeholder="#059669"
                className="h-8 w-24 font-mono text-xs uppercase"
                maxLength={7}
              />
            </div>

            {/* Extracted Swatches */}
            {extractedPalette.length > 0 && (
              <div className="flex items-center gap-1.5 pl-1 border-l border-border">
                <span className="text-[10px] font-medium text-muted-foreground mr-1">
                  Logo colors
                </span>
                {extractedPalette.map((hex) => {
                  const isActive = accentColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      disabled={!canEdit}
                      title={hex.toUpperCase()}
                      aria-label={`Use extracted color ${hex}`}
                      aria-pressed={isActive}
                      onClick={() => {
                        setAccentColor(hex.toLowerCase());
                        setHasChanges(true);
                      }}
                      className={`size-6 rounded-full border transition-transform flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${
                        isActive ? "scale-110 border-foreground ring-1 ring-foreground/30" : "border-border/80 hover:scale-105"
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      {isActive && (
                        <Check
                          className="size-3 stroke-[3]"
                          style={{ color: getReadableTextColor(hex) }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Live Branded Quotation Mini-Preview */}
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
                className="text-[9px] font-bold tracking-[0.14em]"
                style={{ color: tokens.accentText }}
              >
                QUOTATION
              </p>
              {showQuoteNumber && (
                <p className="text-[11px] font-semibold">QT-1042</p>
              )}
            </div>
          </div>

          <div
            className="rounded-md overflow-hidden border"
            style={{ borderColor: tokens.accentBorder }}
          >
            <div
              className="grid grid-cols-3 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wide"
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
              <span className="col-span-2 text-slate-600">Design & responsive development</span>
            </div>
            <div
              className="grid grid-cols-3 px-2.5 py-1.5 text-[10px]"
              style={{ backgroundColor: tokens.rowAlt }}
            >
              <span className="font-semibold">CMS Setup</span>
              <span className="col-span-2 text-slate-600">Content & launch checklist</span>
            </div>
          </div>

          <div
            className="rounded-md px-3 py-2 flex items-center justify-between"
            style={{
              backgroundColor: tokens.totalBg,
              color: tokens.totalInk,
            }}
          >
            <span className="text-[9px] font-bold uppercase tracking-[0.1em]">
              Total Project Investment
            </span>
            <span className="text-sm font-bold tabular-nums">₹1,25,000</span>
          </div>
        </div>
      </SettingsSection>

      {/* 2. Layout Templates */}
      <SettingsSection
        title="Quotation PDF & Layout Templates"
        description="Select visual styling, brand layout, and presentation density for new customer quotes."
        icon={LayoutTemplate}
      >
        {/* Visual Template Thumbnails */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {TEMPLATES.map((tmpl) => {
            const isSelected = selectedTemplate === tmpl.id;
            return (
              <button
                key={tmpl.id}
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  setSelectedTemplate(tmpl.id as QuotationTemplateId);
                  setHasChanges(true);
                }}
                className={`relative p-3 rounded-xl border text-left cursor-pointer transition-all duration-150 flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isSelected
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30 shadow-xs"
                    : "border-border/80 hover:border-border hover:bg-muted/30 bg-card"
                }`}
              >
                {/* Visual Preview Miniature */}
                <div className="w-full h-20 rounded-lg bg-muted/40 border border-border/50 p-2 mb-2.5 flex flex-col justify-between overflow-hidden pointer-events-none">
                  {tmpl.id === "modern" && (
                    <div className="space-y-1.5 w-full">
                      <div className="flex items-center justify-between">
                        <div className="h-2 w-10 rounded" style={{ backgroundColor: tokens.accent }} />
                        <div className="h-1.5 w-6 rounded bg-muted-foreground/30" />
                      </div>
                      <div className="h-0.5 w-full" style={{ backgroundColor: tokens.accent }} />
                      <div className="space-y-1">
                        <div className="h-1.5 w-full bg-muted-foreground/20 rounded-xs" />
                        <div className="h-1.5 w-4/5 bg-muted-foreground/15 rounded-xs" />
                        <div className="h-1.5 w-3/4 bg-muted-foreground/15 rounded-xs" />
                      </div>
                      <div className="flex justify-end pt-1">
                        <div className="h-2.5 w-12 rounded" style={{ backgroundColor: tokens.totalBg }} />
                      </div>
                    </div>
                  )}

                  {tmpl.id === "classic" && (
                    <div className="space-y-1 w-full border border-border/70 p-1 rounded-xs bg-background/50 h-full flex flex-col justify-between">
                      <div
                        className="flex items-center justify-between pb-1"
                        style={{ borderBottom: `2px double ${tokens.accent}` }}
                      >
                        <div className="h-2 w-8 rounded-xs" style={{ backgroundColor: tokens.accent }} />
                        <div className="h-1.5 w-8 rounded-xs bg-foreground/40" />
                      </div>
                      <div className="grid grid-cols-3 gap-0.5 py-0.5">
                        <div className="h-1.5 bg-muted-foreground/20" />
                        <div className="h-1.5 bg-muted-foreground/20" />
                        <div className="h-1.5 bg-muted-foreground/20" />
                        <div className="h-1.5 bg-muted-foreground/10" />
                        <div className="h-1.5 bg-muted-foreground/10" />
                        <div className="h-1.5 bg-muted-foreground/10" />
                      </div>
                      <div className="border-t border-border/60 pt-0.5 flex justify-between">
                        <div className="h-1.5 w-6 bg-muted-foreground/30" />
                        <div className="h-1.5 w-8" style={{ backgroundColor: tokens.totalBg }} />
                      </div>
                    </div>
                  )}

                  {tmpl.id === "compact" && (
                    <div className="space-y-1 w-full h-full flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <div className="h-1.5 w-12 rounded-xs" style={{ backgroundColor: tokens.accent }} />
                        <div className="h-1.5 w-10 rounded-xs bg-muted-foreground/40" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="h-1 w-full bg-muted-foreground/25" />
                        <div className="h-1 w-full" style={{ backgroundColor: tokens.accentSoft }} />
                        <div className="h-1 w-full bg-muted-foreground/25" />
                        <div className="h-1 w-full" style={{ backgroundColor: tokens.accentSoft }} />
                        <div className="h-1 w-full bg-muted-foreground/25" />
                      </div>
                      <div className="flex justify-end gap-1">
                        <div className="h-1.5 w-6 bg-muted-foreground/30" />
                        <div className="h-1.5 w-6" style={{ backgroundColor: tokens.totalBg }} />
                      </div>
                    </div>
                  )}
                </div>

                {/* Template Details */}
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <p className="font-semibold text-xs text-foreground tracking-tight">
                      {tmpl.name}
                    </p>
                    {isSelected && (
                      <div className="w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                    {tmpl.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Branding & Header Elements */}
        <div className="pt-2">
          <h5 className="text-xs font-semibold text-foreground mb-2 px-1">
            Branding & Header Elements
          </h5>
          <div className="divide-y divide-border/40 border border-border/60 rounded-lg px-3 bg-muted/10">
            <SettingsToggleRow
              label="Show Company Logo"
              description="Display your quotation logo on the top header of new quotation documents."
              checked={showCompanyLogo}
              onCheckedChange={(c) => {
                setShowCompanyLogo(c);
                setHasChanges(true);
              }}
            />
            <SettingsToggleRow
              label="Show Company Address & Contact"
              description="Include registered office location, contact phone, and official email on the quote header."
              checked={showCompanyAddress}
              onCheckedChange={(c) => {
                setShowCompanyAddress(c);
                setHasChanges(true);
              }}
            />
            <SettingsToggleRow
              label="Show GSTIN / Tax Registration Number"
              description="Display company GSTIN / corporate tax identification on the quotation document."
              checked={showGSTIN}
              onCheckedChange={(c) => {
                setShowGSTIN(c);
                setHasChanges(true);
              }}
            />
            <SettingsToggleRow
              label="Show Authorized Signatory Block"
              description="Display signature line, signee name, and acceptance confirmation block."
              checked={showAuthorizedSignatory}
              onCheckedChange={(c) => {
                setShowAuthorizedSignatory(c);
                setHasChanges(true);
              }}
            />
            <SettingsToggleRow
              label="Show Page Numbers"
              description="Include document pagination indicators (e.g., Page 1 of 2) in footer."
              checked={showPageNumber}
              onCheckedChange={(c) => {
                setShowPageNumber(c);
                setHasChanges(true);
              }}
            />
            <SettingsToggleRow
              label="Show Generated Date & Timestamp"
              description="Print quote creation timestamp and system reference metadata."
              checked={showGeneratedDate}
              onCheckedChange={(c) => {
                setShowGeneratedDate(c);
                setHasChanges(true);
              }}
            />
          </div>
        </div>
      </SettingsSection>
    </div>
  );
}
