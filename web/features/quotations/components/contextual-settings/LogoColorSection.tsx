"use client";

import { Check, ImagePlus, Loader2, Palette, Sparkles, Trash2 } from "lucide-react";
import type { RefObject } from "react";
import {
  DEFAULT_QUOTATION_ACCENT,
  getReadableTextColor,
  isValidHexColor,
} from "@/shared/lib/quotation-theme";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export function LogoColorSection({
  fileInputRef,
  canEdit,
  quotationLogo,
  effectiveLogo,
  isUploading,
  isRemoving,
  isExtracting,
  accentColor,
  hexDraft,
  extractedPalette,
  onLogoFile,
  onRemoveLogo,
  onColorPick,
  onHexChange,
  onHexBlur,
  onReExtract,
  onSelectPaletteColor,
}: {
  fileInputRef: RefObject<HTMLInputElement | null>;
  canEdit: boolean;
  quotationLogo: string | null;
  effectiveLogo: string | null;
  isUploading: boolean;
  isRemoving: boolean;
  isExtracting: boolean;
  accentColor: string;
  hexDraft: string;
  extractedPalette: string[];
  onLogoFile: (file: File) => void;
  onRemoveLogo: () => void;
  onColorPick: (color: string) => void;
  onHexChange: (raw: string) => void;
  onHexBlur: () => void;
  onReExtract: () => void;
  onSelectPaletteColor: (hex: string) => void;
}) {
  return (
    <section className="space-y-2.5">
      <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
        <Palette className="size-3.5" />
        Logo &amp; Color
      </h3>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onLogoFile(file);
          e.target.value = "";
        }}
      />

      <div className="rounded-xl border border-border bg-card p-3 space-y-3">
        {/* Logo Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-16 rounded-lg border border-border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0 px-1.5">
              {isUploading ? (
                <Loader2 className="size-4 animate-spin text-primary" />
              ) : quotationLogo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={quotationLogo}
                  alt="Quotation logo"
                  className="max-h-7 max-w-full object-contain"
                />
              ) : (
                <ImagePlus className="size-4 text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">
                {quotationLogo ? "Custom logo" : "Quotation logo"}
              </p>
              <p className="crm-type-caption text-muted-foreground truncate">
                PNG, JPG, WebP, SVG
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 crm-type-caption"
              disabled={!canEdit || isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {quotationLogo ? "Change" : "Upload"}
            </Button>
            {quotationLogo && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Remove quotation logo"
                className="size-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                disabled={!canEdit || isRemoving}
                onClick={onRemoveLogo}
              >
                {isRemoving ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Trash2 className="size-3.5" />
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Color Row */}
        <div className="pt-2.5 border-t border-border/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="relative flex size-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-border">
              <input
                type="color"
                aria-label="Pick accent color"
                disabled={!canEdit}
                value={
                  isValidHexColor(accentColor)
                    ? accentColor
                    : DEFAULT_QUOTATION_ACCENT
                }
                onChange={(e) => onColorPick(e.target.value.toLowerCase())}
                className="absolute -inset-2 size-12 cursor-pointer border-0 p-0"
              />
            </label>
            <Input
              aria-label="Accent hex color"
              disabled={!canEdit}
              value={hexDraft}
              onChange={(e) => onHexChange(e.target.value)}
              onBlur={onHexBlur}
              placeholder="#059669"
              className="h-7 w-22 font-mono crm-type-caption uppercase px-2"
              maxLength={7}
            />
          </div>

          {effectiveLogo && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 crm-type-caption gap-1 text-muted-foreground hover:text-foreground"
              disabled={!canEdit || isExtracting}
              onClick={onReExtract}
            >
              {isExtracting ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Sparkles className="size-3" />
              )}
              Match logo
            </Button>
          )}
        </div>

        {extractedPalette.length > 0 && (
          <div className="flex items-center gap-1.5">
            {extractedPalette.map((hex) => {
              const isActive = accentColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  disabled={!canEdit}
                  title={hex.toUpperCase()}
                  aria-label={`Use color ${hex}`}
                  aria-pressed={isActive}
                  onClick={() => onSelectPaletteColor(hex.toLowerCase())}
                  className={cn(
                    "size-6 rounded-full border flex items-center justify-center cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "scale-110 border-foreground"
                      : "border-border hover:scale-105"
                  )}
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
    </section>
  );
}
