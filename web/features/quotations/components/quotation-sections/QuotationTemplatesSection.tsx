"use client";

import React, { useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  Loader2,
  Palette,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { SettingsSection } from "@/shared/components/crm/ContextualSettingsComponents";
import {
  DEFAULT_QUOTATION_ACCENT,
  deriveQuotationThemeTokens,
  extractPaletteFromLogo,
  getReadableTextColor,
  isValidHexColor,
  type QuotationTemplateId,
} from "@/shared/lib/quotation-theme";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { QuotationLayoutTemplatesCard } from "./templates/QuotationLayoutTemplatesCard";
import { QuotationMiniPreviewCard } from "./templates/QuotationMiniPreviewCard";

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
            isDragging ? "border-primary bg-primary/5" : "border-border bg-muted/20"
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

        <QuotationMiniPreviewCard
          selectedTemplate={selectedTemplate}
          tokens={tokens}
          showCompanyLogo={showCompanyLogo}
          effectivePreviewLogo={effectivePreviewLogo}
          workspaceName={workspaceName}
          showQuoteNumber={showQuoteNumber}
        />
      </SettingsSection>

      <QuotationLayoutTemplatesCard
        selectedTemplate={selectedTemplate}
        setSelectedTemplate={setSelectedTemplate}
        tokens={tokens}
        canEdit={canEdit}
        showCompanyLogo={showCompanyLogo}
        setShowCompanyLogo={setShowCompanyLogo}
        showCompanyAddress={showCompanyAddress}
        setShowCompanyAddress={setShowCompanyAddress}
        showGSTIN={showGSTIN}
        setShowGSTIN={setShowGSTIN}
        showAuthorizedSignatory={showAuthorizedSignatory}
        setShowAuthorizedSignatory={setShowAuthorizedSignatory}
        showPageNumber={showPageNumber}
        setShowPageNumber={setShowPageNumber}
        showGeneratedDate={showGeneratedDate}
        setShowGeneratedDate={setShowGeneratedDate}
        setHasChanges={setHasChanges}
      />
    </div>
  );
}
