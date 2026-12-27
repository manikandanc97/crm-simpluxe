"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, FileText, Loader2, Save, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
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
  isValidHexColor,
  type QuotationTemplateId,
} from "@/shared/lib/quotation-theme";
import {
  TemplateOption,
  TEMPLATES,
  CURRENCIES,
  PAYMENT_PRESETS,
} from "../constants/quotation-settings.constants";
import { LogoColorSection } from "./contextual-settings/LogoColorSection";
import { TemplatePickerSection } from "./contextual-settings/TemplatePickerSection";
import { UnsavedChangesDialog } from "./contextual-settings/UnsavedChangesDialog";
import {
  type VisibilityItem,
  VisibilityTogglesSection,
} from "./contextual-settings/VisibilityTogglesSection";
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

export function QuotationContextualSettings({
  open,
  onOpenChange,
}: QuotationContextualSettingsProps) {
  const { user } = useAuth();
  const tenantId =
    user?.tenantId ||
    (user as { activeTenantId?: string })?.activeTenantId ||
    "default";

  const [selectedTemplate, setSelectedTemplate] =
    useState<QuotationTemplateId>("modern");
  const [accentColor, setAccentColor] = useState<string>(DEFAULT_QUOTATION_ACCENT);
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
    { key: "logo", label: "Company Logo", description: "Show logo in header (falls back to name).", checked: showCompanyLogo, onChange: (c) => { setShowCompanyLogo(c); markDirty(); } },
    { key: "address", label: "Company Address", description: "Show office address under brand.", checked: showCompanyAddress, onChange: (c) => { setShowCompanyAddress(c); markDirty(); } },
    { key: "gstin", label: "GSTIN / Tax ID", description: "Show tax registration number.", checked: showGSTIN, onChange: (c) => { setShowGSTIN(c); markDirty(); } },
    { key: "quoteNumber", label: "Quote Number", description: "Show reference ID (e.g. QT-1042).", checked: showQuoteNumber, onChange: (c) => { setShowQuoteNumber(c); markDirty(); } },
    { key: "signatory", label: "Authorized Signatory", description: "Show signature & acceptance block.", checked: showAuthorizedSignatory, onChange: (c) => { setShowAuthorizedSignatory(c); markDirty(); } },
    { key: "generatedDate", label: "Generated Date", description: "Show print/export date in footer.", checked: showGeneratedDate, onChange: (c) => { setShowGeneratedDate(c); markDirty(); } },
    { key: "pageNumber", label: "Page Numbers", description: "Show pagination in footer.", checked: showPageNumber, onChange: (c) => { setShowPageNumber(c); markDirty(); } },
    { key: "qrCode", label: "Verification QR Code", description: "Show scannable authenticity QR code.", checked: showQrCode, onChange: (c) => { setShowQrCode(c); markDirty(); } },
  ];

  return (
    <>
      <Dialog open={open} onOpenChange={handleRequestClose}>
        <DialogContent
          className="w-full sm:max-w-5xl lg:max-w-5xl h-[86vh] max-h-190 p-0 gap-0 overflow-hidden border border-border bg-card text-foreground shadow-lg rounded-2xl flex flex-col outline-none"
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
            <div className="overflow-y-auto p-4 sm:p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-border/60 custom-scrollbar bg-background/50">
              <TemplatePickerSection
                selectedTemplate={selectedTemplate}
                canEdit={canEdit}
                onSelectTemplate={(tmpl) => {
                  setSelectedTemplate(tmpl);
                  markDirty();
                }}
                onReset={handleReset}
              />

              <LogoColorSection
                fileInputRef={fileInputRef}
                canEdit={canEdit}
                quotationLogo={quotationLogo}
                effectiveLogo={effectiveLogo}
                isUploading={uploadLogoMutation.isPending}
                isRemoving={removeLogoMutation.isPending}
                isExtracting={isExtracting}
                accentColor={accentColor}
                hexDraft={hexInput ?? accentColor}
                extractedPalette={extractedPalette}
                onLogoFile={(file) => void handleLogoFile(file)}
                onRemoveLogo={() => void handleRemoveLogo()}
                onColorPick={(color) => {
                  setAccentColor(color);
                  markDirty();
                }}
                onHexChange={handleHexChange}
                onHexBlur={() => setHexInput(null)}
                onReExtract={() => void handleReExtract()}
                onSelectPaletteColor={(hex) => {
                  setAccentColor(hex);
                  markDirty();
                }}
              />

              <VisibilityTogglesSection items={visibilityItems} canEdit={canEdit} />
            </div>

            {/* Right: Live Preview */}
            <div className="overflow-y-auto bg-muted/40 p-5 sm:p-6 custom-scrollbar flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Live Preview
                </span>
                <span className="crm-type-caption text-muted-foreground">Updates instantly</span>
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
                <span className="text-muted-foreground flex items-center gap-1.5 crm-type-caption font-medium">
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

      <UnsavedChangesDialog
        open={showExitConfirm}
        onOpenChange={setShowExitConfirm}
        onDiscard={() => {
          setShowExitConfirm(false);
          setHasChanges(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
