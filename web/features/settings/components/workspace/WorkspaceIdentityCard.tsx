"use client";

import React from "react";
import { Upload, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import type { WorkspaceDataType } from "@/shared/types/settings";

interface WorkspaceIdentityCardProps {
  workspace: Partial<WorkspaceDataType> | null | undefined;
  initials: string;
  uploadingLogo: boolean;
  isDragging: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  handleDragOver: (e: React.DragEvent) => void;
  handleDragLeave: (e: React.DragEvent) => void;
  handleDrop: (e: React.DragEvent) => void;
  handleRemoveLogo: () => void;
}

export function WorkspaceIdentityCard({
  workspace,
  initials,
  uploadingLogo,
  isDragging,
  fileInputRef,
  handleDragOver,
  handleDragLeave,
  handleDrop,
  handleRemoveLogo,
}: WorkspaceIdentityCardProps) {
  return (
    <CRMCard hoverable={false} className="p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Left: Logo & Organization Name */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !uploadingLogo && fileInputRef.current?.click()}
            className={`relative group cursor-pointer size-14 rounded-xl border transition-colors flex items-center justify-center overflow-hidden bg-muted shrink-0 ${
              isDragging
                ? "border-primary bg-primary/10 ring-2 ring-primary/20"
                : "border-border hover:border-primary/50"
            }`}
          >
            {uploadingLogo ? (
              <Loader2 className="size-4 animate-spin text-primary" />
            ) : workspace?.logo ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={workspace.logo}
                  alt={workspace.name || "Company Logo"}
                  className="size-full object-contain p-1.5"
                />
                <div className="absolute inset-0 bg-foreground/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-background">
                  <Upload className="size-4" />
                </div>
              </>
            ) : (
              <>
                <div className="flex size-full items-center justify-center bg-primary text-primary-foreground text-base font-semibold select-none">
                  {initials}
                </div>
                <div className="absolute inset-0 bg-foreground/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-background">
                  <Upload className="size-4" />
                </div>
              </>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-foreground truncate">
              {workspace?.name || "My Workspace"}
            </h2>
            <p className="text-xs text-muted-foreground truncate mt-0.5">
              {workspace?.taxId ? `GSTIN: ${workspace.taxId}` : "No tax ID added"}
            </p>
          </div>
        </div>

        {/* Right: Logo Actions */}
        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingLogo}
            >
              <Upload className="size-3.5" />
              {workspace?.logo ? "Change Logo" : "Upload Logo"}
            </Button>

            {workspace?.logo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={handleRemoveLogo}
                disabled={uploadingLogo}
              >
                <Trash2 className="size-3.5" />
                Remove
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            PNG, JPG, or WebP (max 5MB)
          </p>
        </div>
      </div>
    </CRMCard>
  );
}
