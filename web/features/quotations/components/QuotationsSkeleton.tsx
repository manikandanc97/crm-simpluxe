import React from "react";
import { FileText, Plus } from "lucide-react";
import { PageLoadingState } from "@/shared/components/crm/PageFeedbackStates";

export function QuotationsSkeleton() {
  return (
    <PageLoadingState
      title="Quotations"
      description="Generate and manage sales quotes with real-time tracking and conversion status."
      icon={FileText}
      primaryAction={{
        label: "Create Quote",
        icon: Plus,
        onClick: () => {},
        disabled: true,
      }}
      rows={10}
      cols={6}
      hasAvatar={false}
    />
  );
}


