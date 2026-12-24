"use client";

import React from "react";
import { Building2, Hash, IndianRupee, Globe, MapPin, Pencil } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import type { WorkspaceDataType } from "@/shared/types/settings";

interface WorkspaceOverviewCardProps {
  workspace: Partial<WorkspaceDataType> | null | undefined;
  onOpenEditModal: () => void;
}

export function WorkspaceOverviewCard({
  workspace,
  onOpenEditModal,
}: WorkspaceOverviewCardProps) {
  const details = [
    {
      label: "Company Name",
      value: workspace?.name || "Not provided",
      icon: Building2,
      empty: !workspace?.name,
    },
    {
      label: "GSTIN / Tax ID",
      value: workspace?.taxId || "Not registered",
      icon: Hash,
      empty: !workspace?.taxId,
    },
    {
      label: "Currency",
      value: "INR – Indian Rupee (₹)",
      icon: IndianRupee,
      empty: false,
    },
    {
      label: "Timezone",
      value: "Asia/Kolkata (IST, UTC+5:30)",
      icon: Globe,
      empty: false,
    },
    {
      label: "Business Address",
      value: workspace?.address || "Not provided",
      icon: MapPin,
      empty: !workspace?.address,
      fullWidth: true,
    },
  ];

  return (
    <CRMCard hoverable={false} className="p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Organization Information
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Company identity, tax registration, and regional settings used across the CRM.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenEditModal}
          className="h-8 gap-1.5 text-xs shrink-0 self-start sm:self-auto"
        >
          <Pencil className="size-3.5" />
          Edit Details
        </Button>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 divide-y divide-border/60 sm:divide-y-0 sm:gap-x-8 sm:gap-y-5 pt-4">
        {details.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className={`py-2.5 sm:py-0 first:pt-0 last:pb-0 ${item.fullWidth ? "sm:col-span-2" : ""}`}
            >
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Icon className="size-3.5 shrink-0" />
                {item.label}
              </dt>
              <dd
                className={`mt-1 text-sm font-medium ${
                  item.empty ? "text-muted-foreground italic font-normal" : "text-foreground"
                }`}
              >
                {item.value}
              </dd>
            </div>
          );
        })}
      </dl>
    </CRMCard>
  );
}
