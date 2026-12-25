"use client";

import React from "react";
import { Check, Loader2, X } from "lucide-react";
import { FieldIcon } from "@/shared/components/form-fields";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

interface WorkspaceFormData {
  name: string;
  taxId: string;
  timezone: string;
  address: string;
  logo: string | null;
}

interface WorkspaceEditModalProps {
  editModalOpen: boolean;
  setEditModalOpen: (open: boolean) => void;
  formData: WorkspaceFormData;
  setFormData: React.Dispatch<React.SetStateAction<WorkspaceFormData>>;
  handleSaveModal: (e: React.FormEvent) => void;
  isSaving: boolean;
}

export function WorkspaceEditModal({
  editModalOpen,
  setEditModalOpen,
  formData,
  setFormData,
  handleSaveModal,
  isSaving,
}: WorkspaceEditModalProps) {
  return (
    <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
      <DialogContent className="sm:max-w-lg rounded-xl border-border bg-card p-6">
        <DialogHeader>
          <DialogTitle>Edit Organization Details</DialogTitle>
          <DialogDescription>
            Update your company identity, tax registration, and business address.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSaveModal} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="workspace-name">Company Name</Label>
            <div className="relative flex items-center w-full group">
              <FieldIcon iconName="companies" />
              <Input
                id="workspace-name"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Company or Organization Name"
                required
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="workspace-tax-id">GSTIN / Tax ID</Label>
            <div className="relative flex items-center w-full group">
              <FieldIcon iconName="hash" />
              <Input
                id="workspace-tax-id"
                value={formData.taxId}
                onChange={(e) => setFormData((prev) => ({ ...prev, taxId: e.target.value }))}
                placeholder="Enter tax ID / GSTIN"
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="workspace-address">Business Address</Label>
            <div className="relative flex items-center w-full group">
              <FieldIcon iconName="mapPin" />
              <Input
                id="workspace-address"
                value={formData.address}
                onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Enter business address"
                className="pl-9"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="workspace-currency">Currency</Label>
              <div className="relative flex items-center w-full group">
                <FieldIcon iconName="currency" />
                <Input
                  id="workspace-currency"
                  value="INR – Indian Rupee (₹)"
                  disabled
                  readOnly
                  className="bg-muted/50 pl-9 text-muted-foreground"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="workspace-timezone">Timezone</Label>
              <div className="relative flex items-center w-full group">
                <FieldIcon iconName="globe" />
                <Input
                  id="workspace-timezone"
                  value="Asia/Kolkata (IST, UTC+5:30)"
                  disabled
                  readOnly
                  className="bg-muted/50 pl-9 text-muted-foreground"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditModalOpen(false)}
              disabled={isSaving}
            >
              <X className="w-4 h-4" />
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Check className="mr-2 size-4" />}
              {isSaving ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
