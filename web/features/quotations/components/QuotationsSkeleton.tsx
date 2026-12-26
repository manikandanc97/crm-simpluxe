import React from "react";
import { FileText, Palette, Plus } from "lucide-react";
import { PageLoadingState } from "@/shared/components/crm/PageFeedbackStates";

export function QuotationsSkeleton() {
  return (
    <PageLoadingState
      title="Quotations"
      description="Manage quotations and track their status."
      icon={FileText}
      secondaryActions={[{
        label: "Customize",
        icon: Palette,
        onClick: () => {},
        disabled: true,
      }]}
      primaryAction={{
        label: "Create Quote",
        icon: Plus,
        onClick: () => {},
        disabled: true,
      }}
      cols={7}
      selectable
      toolbar={{ filterRows: [["sm:w-[130px]"]], mobileExport: "search" }}
    />
  );
}


