import React from "react";
import { Receipt, Plus } from "lucide-react";
import { PageLoadingState } from "@/shared/components/crm/PageFeedbackStates";

export function InvoicesSkeleton() {
  return (
    <PageLoadingState
      title="Invoices"
      description="Manage billing, tax breakdowns, track payments, and download PDF receipts."
      icon={Receipt}
      primaryAction={{
        label: "Create Invoice",
        icon: Plus,
        onClick: () => {},
        disabled: true,
      }}
      rows={8}
      cols={6}
      hasAvatar={false}
    />
  );
}


