"use client";

import { Calendar, Check, Info, Loader2, Target } from "lucide-react";
import React from "react";
import { AppIcon } from "@/shared/components/icons/icon-registry";
import { Button } from "@/shared/ui/button";
import { DateInput } from "@/shared/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { ScrollArea } from "@/shared/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

export interface RevenueTargetFormState {
  name: string;
  periodType: string;
  value: string;
  currency: string;
  startDate: string;
  endDate: string;
}

export function RevenueTargetDialog({
  open,
  onOpenChange,
  editingId,
  formData,
  setFormData,
  currencyCode,
  isDirty,
  isPending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingId: string | null;
  formData: RevenueTargetFormState;
  setFormData: (data: RevenueTargetFormState) => void;
  currencyCode: string;
  isDirty: boolean;
  isPending: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full sm:max-w-2xl p-0 flex flex-col bg-background max-h-[90vh] overflow-hidden gap-0">
        <DialogHeader className="p-6 border-b shrink-0">
          <DialogTitle className="text-xl">
            {editingId ? "Edit Revenue Target" : "Create New Target"}
          </DialogTitle>
          <DialogDescription>
            Configure specific revenue goals, assignment, and calculation rules.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 p-6">
          <form id="target-form" onSubmit={onSubmit} className="space-y-8 pb-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b">
                <Info className="w-4 h-4 text-primary" />
                <h3 className="font-semibold text-sm">General</h3>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Target Name</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Enter sales target name"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Period Type</Label>
                  <Select
                    value={formData.periodType}
                    onValueChange={(val) => setFormData({ ...formData, periodType: val })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MONTHLY">Monthly</SelectItem>
                      <SelectItem value="QUARTERLY">Quarterly</SelectItem>
                      <SelectItem value="YEARLY">Yearly</SelectItem>
                      <SelectItem value="CUSTOM">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b">
                <Target className="w-4 h-4 text-primary" />
                <h3 className="font-semibold text-sm">Target Value</h3>
              </div>
              <div className="space-y-2">
                <Label>Revenue Amount</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-medium">
                    {currencyCode}
                  </span>
                  <Input
                    type="number"
                    required
                    className="pl-12"
                    value={formData.value}
                    onChange={(e) => setFormData({ ...formData, value: e.target.value })}
                    placeholder="Enter target amount"
                  />
                </div>
                <p className="crm-type-caption text-muted-foreground mt-1">
                  Currency is inherited from global settings.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b">
                <Calendar className="w-4 h-4 text-primary" />
                <h3 className="font-semibold text-sm">Duration</h3>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="target-start-date">Start Date</Label>
                  <DateInput
                    id="target-start-date"
                    required
                    value={formData.startDate}
                    onChange={(date) => setFormData({ ...formData, startDate: date })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="target-end-date">End Date</Label>
                  <DateInput
                    id="target-end-date"
                    required
                    value={formData.endDate}
                    onChange={(date) => setFormData({ ...formData, endDate: date })}
                  />
                </div>
              </div>
            </div>
          </form>
        </ScrollArea>

        <DialogFooter className="m-0 p-6 bg-background border-t shrink-0">
          <div className="flex gap-3 w-full justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="cursor-pointer"
            >
              <AppIcon name="close" size={14} className="mr-1.5" />
              Cancel
            </Button>
            <Button
              type="submit"
              form="target-form"
              disabled={!isDirty || isPending}
              className="px-8"
            >
              {isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
