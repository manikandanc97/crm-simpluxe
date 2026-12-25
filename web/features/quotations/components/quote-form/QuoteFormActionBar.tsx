"use client";

import { ArrowLeft, ArrowRight, Eye, Loader2, Save, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { cn } from "@/shared/lib/utils";
import type { QuotationType } from "@/shared/types/quotation";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import { Skeleton } from "@/shared/ui/skeleton";
import { formatQuotationMoney } from "@/shared/validations/quotation";
import { lastStep, QUOTE_CURRENCY } from "./quote-form-helpers";

const QuotationDocument = dynamic(
  () => import("../QuotationDocument").then((mod) => ({ default: mod.QuotationDocument })),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto my-4 max-w-3xl space-y-5 rounded-lg border border-border bg-card p-6 sm:p-8" aria-busy="true">
        <span role="status" className="sr-only">Loading quotation preview</span>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
        <div className="space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
        <div className="divide-y divide-border rounded-lg border border-border">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="grid grid-cols-3 gap-4 p-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="col-span-2 h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    ),
  }
);

export function QuoteFormActionBar({
  initialData,
  draftBranding,
  isDirty,
  pending,
  isValidating,
  action,
  step,
  projectCountLabel,
  total,
  preview,
  onBack,
  onOpenPreview,
  onClosePreview,
}: {
  initialData?: QuotationType;
  draftBranding?: QuotationType["branding"];
  isDirty: boolean;
  pending: boolean;
  isValidating: boolean;
  action: "save" | "preview";
  step: number;
  projectCountLabel: string;
  total: bigint;
  preview: QuotationType | null;
  onBack: () => void;
  onOpenPreview: () => void;
  onClosePreview: () => void;
}) {
  return (
    <div className="sticky bottom-20 md:bottom-6 z-30 mt-auto rounded-xl border border-border bg-card/95 px-4 py-3 shadow-elevated backdrop-blur-md supports-[backdrop-filter]:bg-card/90 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden items-center gap-3 text-xs sm:flex">
          <div className="flex items-center gap-2">
            <span
              className={cn("size-2 rounded-full", isDirty ? "bg-warning" : "bg-primary/60")}
              aria-hidden="true"
            />
            <span className="text-muted-foreground">
              {isDirty ? "Unsaved changes" : initialData ? `Editing ${initialData.quoteId}` : "Draft"}
            </span>
          </div>
          <span className="h-3.5 w-px bg-border" aria-hidden="true" />
          <span className="text-muted-foreground tabular-nums">{projectCountLabel}</span>
          <span className="h-3.5 w-px bg-border" aria-hidden="true" />
          <span className="font-semibold text-foreground tabular-nums">
            Total {formatQuotationMoney(total, QUOTE_CURRENCY)}
          </span>
        </div>

        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          <Button asChild variant="ghost" size="default">
            <Link href={initialData ? `/quotations/${initialData.id}` : "/quotations"}>
              <X aria-hidden="true" />
              Cancel
            </Link>
          </Button>
          {step > 0 && (
            <Button type="button" variant="outline" disabled={pending || isValidating} onClick={onBack}>
              <ArrowLeft aria-hidden="true" />
              Back
            </Button>
          )}
          {step < lastStep ? (
            <Button type="submit" disabled={isValidating}>
              Next
              <ArrowRight aria-hidden="true" />
            </Button>
          ) : (
            <>
              <Button type="submit" value="save" variant="outline" disabled={pending}>
                {pending && action === "save" ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="size-3.5" />
                    {initialData && initialData.status !== "DRAFT" ? "Save changes" : "Save as draft"}
                  </>
                )}
              </Button>
              {initialData && (
                <Button type="submit" value="preview" disabled={pending}>
                  {pending && action === "preview" ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Saving preview…
                    </>
                  ) : (
                    <>
                      <Eye className="size-3.5" />
                      Preview quotation
                    </>
                  )}
                </Button>
              )}
            </>
          )}
          {(!initialData || step < lastStep) && (
            <Dialog
              open={Boolean(preview)}
              onOpenChange={(open) => {
                if (open) onOpenPreview();
                else onClosePreview();
              }}
            >
              <DialogTrigger asChild>
                <Button type="button" variant="outline" disabled={pending}>
                  <Eye aria-hidden="true" />
                  Preview quotation
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden p-0 sm:max-w-4xl">
                <DialogHeader className="border-b px-5 py-4 pr-12">
                  <DialogTitle>Quotation preview</DialogTitle>
                  <DialogDescription>
                    {initialData
                      ? isDirty
                        ? `Live preview with unsaved changes for ${initialData.quoteId ?? "quotation"}`
                        : `Live preview of ${initialData.quoteId ?? "quotation"}`
                      : "Unsaved draft"}
                  </DialogDescription>
                </DialogHeader>
                <div className="overflow-y-auto bg-muted/30 px-3 pb-5 sm:px-5">
                  {preview && (
                    <QuotationDocument
                      quotation={{
                        ...preview,
                        branding: preview.branding ?? draftBranding,
                      }}
                    />
                  )}
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>
    </div>
  );
}
