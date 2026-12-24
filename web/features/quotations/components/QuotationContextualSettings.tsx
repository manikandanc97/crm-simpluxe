"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  X,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { AppIcon } from "@/shared/components/icons/app-icon";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  useQuotationSettings,
  useRemoveQuotationLogo,
  useSaveQuotationSettings,
  useUploadQuotationLogo,
} from "@/shared/hooks/crm/use-quotation-settings";
import {
  DEFAULT_QUOTATION_ACCENT,
  extractPaletteFromLogo,
  getReadableTextColor,
  isValidHexColor,
  type QuotationTemplateId,
} from "@/shared/lib/quotation-theme";
import { cn } from "@/shared/lib/utils";
import {
  TemplateOption,
  TEMPLATES,
  CURRENCIES,
  PAYMENT_PRESETS,
} from "../constants/quotation-settings.constants";
import { QuotationLivePreview } from "./QuotationLivePreview";

export interface QuotationContextualSettingsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultSection?: string;
}

export type { TemplateOption };
export { TEMPLATES, CURRENCIES, PAYMENT_PRESETS };

const ACCEPTED_LOGO_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
]);

interface VisibilityItem {
  key: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function QuotationContextualSettings({
  open,
  onOpenChange,
}: QuotationContextualSettingsProps) {
  const { user } = useAuth();
  const tenantId =
    user?.tenantId ||
    (user as { activeTenantId?: string })?.activeTenantId ||
    "default";

  // DB-backed Quotation Theme Settings
  const [selectedTemplate, setSelectedTemplate] =
    useState<QuotationTemplateId>("modern");
  const [accentColor, setAccentColor] = useState<string>(
    DEFAULT_QUOTATION_ACCENT
  );
  const [quotationLogo, setQuotationLogo] = useState<string | null>(null);
  const [extractedPalette, setExtractedPalette] = useState<string[]>([]);
  const [showQuoteNumber, setShowQuoteNumber] = useState(true);
  const [showCompanyLogo, setShowCompanyLogo] = useState(true);
  const [showCompanyAddress, setShowCompanyAddress] = useState(true);
  const [showGSTIN, setShowGSTIN] = useState(true);
  const [showAuthorizedSignatory, setShowAuthorizedSignatory] = useState(true);
  const [showPageNumber, setShowPageNumber] = useState(true);
  const [showGeneratedDate, setShowGeneratedDate] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);

  const [hexInput, setHexInput] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedThemeKeyRef = useRef<string | null>(null);

  const quotationSettingsQuery = useQuotationSettings(open);
  const saveQuotationThemeMutation = useSaveQuotationSettings();
  const uploadLogoMutation = useUploadQuotationLogo();
  const removeLogoMutation = useRemoveQuotationLogo();

  const serverData = quotationSettingsQuery.data;
  const canEdit = serverData?.canEdit ?? true;
  const workspaceName = serverData?.workspaceName || "Your Company";
  const effectiveLogo = quotationLogo || serverData?.workspaceLogo || null;
  const branding = serverData?.branding;

  // Hydrate theme settings from DB when modal opens
  useEffect(() => {
    if (!open) {
      hydratedThemeKeyRef.current = null;
      return;
    }
    if (!serverData) return;
    const versionKey = `${tenantId}:${serverData.theme.updatedAt ?? "default"}:${serverData.theme.logo ?? "none"}`;
    if (hydratedThemeKeyRef.current === versionKey) return;
    hydratedThemeKeyRef.current = versionKey;

    setSelectedTemplate(serverData.theme.template);
    setAccentColor(serverData.theme.accentColor);
    setQuotationLogo(serverData.theme.logo);
    setExtractedPalette(serverData.theme.extractedPalette);
    setShowQuoteNumber(serverData.theme.showQuoteNumber);
    setShowCompanyLogo(serverData.theme.showCompanyLogo);
    setShowCompanyAddress(serverData.theme.showCompanyAddress);
    setShowGSTIN(serverData.theme.showGSTIN);
    setShowAuthorizedSignatory(serverData.theme.showAuthorizedSignatory);
    setShowPageNumber(serverData.theme.showPageNumber);
    setShowGeneratedDate(serverData.theme.showGeneratedDate);
    setShowQrCode(serverData.theme.showQrCode ?? true);
    setHasChanges(false);
  }, [open, serverData, tenantId]);

  const markDirty = () => setHasChanges(true);

  const handleRequestClose = (nextOpen: boolean) => {
    if (!nextOpen && hasChanges) {
      setShowExitConfirm(true);
      return;
    }
    onOpenChange(nextOpen);
  };

  const handleLogoFile = async (file: File) => {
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
      const result = await uploadLogoMutation.mutateAsync(file);
      setQuotationLogo(result.logo);
      setShowCompanyLogo(true);
      if (palette.length > 0) {
        setExtractedPalette(palette);
        setAccentColor(palette[0]);
        markDirty();
      }
    } catch {
      // Mutation surfaces error toast.
    }
  };

  const handleReExtract = async () => {
    if (!effectiveLogo) return;
    setIsExtracting(true);
    try {
      const palette = await extractPaletteFromLogo(effectiveLogo, 5);
      if (palette.length === 0) {
        toast.info("Could not detect distinct colors. Pick one manually.");
        return;
      }
      setExtractedPalette(palette);
      setAccentColor(palette[0]);
      markDirty();
      toast.success("Accent color matched from logo");
    } catch {
      toast.error("Unable to read logo colors. Pick a color manually.");
    } finally {
      setIsExtracting(false);
    }
  };

  const handleRemoveLogo = async () => {
    try {
      await removeLogoMutation.mutateAsync();
      setQuotationLogo(null);
    } catch {
      // Mutation surfaces error toast.
    }
  };

  const handleHexChange = (raw: string) => {
    setHexInput(raw);
    const normalized = raw.startsWith("#") ? raw : `#${raw}`;
    if (isValidHexColor(normalized)) {
      setAccentColor(normalized.toLowerCase());
      setHexInput(null);
      markDirty();
    }
  };

  const handleReset = () => {
    setSelectedTemplate("modern");
    setAccentColor(DEFAULT_QUOTATION_ACCENT);
    setExtractedPalette([]);
    setShowQuoteNumber(true);
    setShowCompanyLogo(true);
    setShowCompanyAddress(true);
    setShowGSTIN(true);
    setShowAuthorizedSignatory(true);
    setShowPageNumber(true);
    setShowGeneratedDate(true);
    setShowQrCode(true);
    markDirty();
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (canEdit) {
        await saveQuotationThemeMutation.mutateAsync({
          template: selectedTemplate,
          accentColor,
          logo: quotationLogo,
          extractedPalette,
          showQuoteNumber,
          showCompanyLogo,
          showCompanyAddress,
          showGSTIN,
          showAuthorizedSignatory,
          showPageNumber,
          showGeneratedDate,
          showQrCode,
        });
      }
      setHasChanges(false);
      toast.success("Quotation settings saved");
      onOpenChange(false);
    } catch {
      toast.error("Failed to save quotation settings");
    } finally {
      setIsSaving(false);
    }
  };

  const visibilityItems: VisibilityItem[] = [
    {
      key: "logo",
      label: "Company Logo",
      description: "Show logo in header (falls back to name).",
      checked: showCompanyLogo,
      onChange: (c) => {
        setShowCompanyLogo(c);
        markDirty();
      },
    },
    {
      key: "address",
      label: "Company Address",
      description: "Show office address under brand.",
      checked: showCompanyAddress,
      onChange: (c) => {
        setShowCompanyAddress(c);
        markDirty();
      },
    },
    {
      key: "gstin",
      label: "GSTIN / Tax ID",
      description: "Show tax registration number.",
      checked: showGSTIN,
      onChange: (c) => {
        setShowGSTIN(c);
        markDirty();
      },
    },
    {
      key: "quoteNumber",
      label: "Quote Number",
      description: "Show reference ID (e.g. QT-1042).",
      checked: showQuoteNumber,
      onChange: (c) => {
        setShowQuoteNumber(c);
        markDirty();
      },
    },
    {
      key: "signatory",
      label: "Authorized Signatory",
      description: "Show signature & acceptance block.",
      checked: showAuthorizedSignatory,
      onChange: (c) => {
        setShowAuthorizedSignatory(c);
        markDirty();
      },
    },
    {
      key: "generatedDate",
      label: "Generated Date",
      description: "Show print/export date in footer.",
      checked: showGeneratedDate,
      onChange: (c) => {
        setShowGeneratedDate(c);
        markDirty();
      },
    },
    {
      key: "pageNumber",
      label: "Page Numbers",
      description: "Show pagination in footer.",
      checked: showPageNumber,
      onChange: (c) => {
        setShowPageNumber(c);
        markDirty();
      },
    },
    {
      key: "qrCode",
      label: "Verification QR Code",
      description: "Show scannable authenticity QR code.",
      checked: showQrCode,
      onChange: (c) => {
        setShowQrCode(c);
        markDirty();
      },
    },
  ];

  const hexDraft = hexInput ?? accentColor;

  return (
    <>
      <Dialog open={open} onOpenChange={handleRequestClose}>
        <DialogContent
          className="w-full sm:max-w-5xl lg:max-w-5xl h-[86vh] max-h-[760px] p-0 gap-0 overflow-hidden border border-border bg-card text-foreground shadow-lg rounded-2xl flex flex-col outline-none"
          showCloseButton={false}
        >
          {/* Header */}
          <DialogHeader className="shrink-0 px-5 sm:px-6 py-3.5 border-b border-border/60 bg-muted/20 flex-row items-center justify-between gap-4 space-y-0">
            <div className="flex items-center gap-3 min-w-0">
              <AppIcon
                name="Quotation Settings"
                icon={FileText}
                size={18}
                className="size-5 shrink-0 text-primary"
              />
              <div className="min-w-0">
                <DialogTitle className="text-sm sm:text-base font-bold text-foreground tracking-tight truncate">
                  Quotation Settings
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground truncate mt-0.5">
                  Customize template, logo, color, and what appears on your quotations.
                </DialogDescription>
              </div>
            </div>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => handleRequestClose(false)}
              className="group text-muted-foreground hover:text-foreground h-8 w-8 rounded-lg shrink-0 cursor-pointer hover:bg-muted/60"
            >
              <AppIcon
                name="close"
                icon={X}
                size={16}
                className="size-4 text-muted-foreground group-hover:text-foreground"
              />
              <span className="sr-only">Close</span>
            </Button>
          </DialogHeader>

          {/* Split Body: Controls (Left) + Live Preview (Right) */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] overflow-hidden">
            {/* Left: Simple Controls */}
            <div className="overflow-y-auto p-4 sm:p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-border/60 custom-scrollbar bg-background/50">
              {/* 1. Template */}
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
                    onClick={handleReset}
                    className="h-6 px-2 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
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
                        onClick={() => {
                          setSelectedTemplate(tmpl.id as QuotationTemplateId);
                          markDirty();
                        }}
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

              {/* 2. Logo & Accent Color */}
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
                    if (file) void handleLogoFile(file);
                    e.target.value = "";
                  }}
                />

                <div className="rounded-xl border border-border bg-card p-3 space-y-3">
                  {/* Logo Row */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-10 w-16 rounded-lg border border-border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0 px-1.5">
                        {uploadLogoMutation.isPending ? (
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
                        <p className="text-[11px] text-muted-foreground truncate">
                          PNG, JPG, WebP, SVG
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        disabled={!canEdit || uploadLogoMutation.isPending}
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
                          disabled={!canEdit || removeLogoMutation.isPending}
                          onClick={() => void handleRemoveLogo()}
                        >
                          {removeLogoMutation.isPending ? (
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
                          onChange={(e) => {
                            setAccentColor(e.target.value.toLowerCase());
                            markDirty();
                          }}
                          className="absolute -inset-2 size-12 cursor-pointer border-0 p-0"
                        />
                      </label>
                      <Input
                        aria-label="Accent hex color"
                        disabled={!canEdit}
                        value={hexDraft}
                        onChange={(e) => handleHexChange(e.target.value)}
                        onBlur={() => setHexInput(null)}
                        placeholder="#059669"
                        className="h-7 w-22 font-mono text-[11px] uppercase px-2"
                        maxLength={7}
                      />
                    </div>

                    {effectiveLogo && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
                        disabled={!canEdit || isExtracting}
                        onClick={() => void handleReExtract()}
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
                        const isActive =
                          accentColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            disabled={!canEdit}
                            title={hex.toUpperCase()}
                            aria-label={`Use color ${hex}`}
                            aria-pressed={isActive}
                            onClick={() => {
                              setAccentColor(hex.toLowerCase());
                              markDirty();
                            }}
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

              {/* 3. Show / Hide Elements */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Eye className="size-3.5" />
                  Show / Hide on Quotation
                </h3>

                <div className="rounded-xl border border-border bg-card divide-y divide-border/50">
                  {visibilityItems.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 px-3.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground leading-tight">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">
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
            </div>

            {/* Right: Live Preview */}
            <div className="overflow-y-auto bg-muted/40 p-5 sm:p-6 custom-scrollbar flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Live Preview
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Updates instantly
                </span>
              </div>

              <div className="my-auto mx-auto w-full max-w-lg">
                <QuotationLivePreview
                  template={selectedTemplate}
                  accentColor={accentColor}
                  logo={effectiveLogo}
                  companyName={workspaceName}
                  companyAddress={branding?.address}
                  companyGstin={branding?.gstin}
                  companyWebsite={branding?.website}
                  companyEmail={branding?.email}
                  companyPhone={branding?.phone}
                  showQuoteNumber={showQuoteNumber}
                  showCompanyLogo={showCompanyLogo}
                  showCompanyAddress={showCompanyAddress}
                  showGSTIN={showGSTIN}
                  showAuthorizedSignatory={showAuthorizedSignatory}
                  showPageNumber={showPageNumber}
                  showGeneratedDate={showGeneratedDate}
                  showQrCode={showQrCode}
                />
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 px-5 sm:px-6 py-3 border-t border-border/60 bg-muted/20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              {hasChanges ? (
                <span className="flex items-center gap-1.5 text-warning font-semibold">
                  <AlertTriangle className="size-3.5 text-amber-500" />
                  Unsaved changes
                </span>
              ) : (
                <span className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-medium">
                  <Check className="size-3.5 text-primary" />
                  All settings up to date
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleRequestClose(false)}
                className="h-8.5 px-3.5 text-xs font-semibold rounded-lg"
                disabled={isSaving}
              >
                <X className="size-3.5" />
                Close
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSave}
                disabled={isSaving || !hasChanges || !canEdit}
                className="h-8.5 px-4 text-xs font-semibold gap-1.5 rounded-lg"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="size-3.5" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Unsaved Changes Confirmation */}
      <AlertDialog open={showExitConfirm} onOpenChange={setShowExitConfirm}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500" />
              Discard Unsaved Changes?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              You have unsaved changes. If you close now, your edits will be discarded.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs font-semibold h-8.5">
              <Pencil aria-hidden="true" />
              Keep Editing
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowExitConfirm(false);
                setHasChanges(false);
                onOpenChange(false);
              }}
              className="text-xs font-semibold h-8.5 bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              <Undo2 aria-hidden="true" />
              Discard &amp; Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
