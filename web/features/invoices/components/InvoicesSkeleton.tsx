import React from "react";
import { ReceiptIndianRupee, Plus } from "lucide-react";
import { PageLoadingState } from "@/shared/components/crm/PageFeedbackStates";

export function InvoicesSkeleton() {
  return (
    <PageLoadingState
      title="Invoices"
      description="Official client billing documents linked to projects."
      icon={ReceiptIndianRupee}
      primaryAction={{
        label: "Create Invoice",
        icon: Plus,
        onClick: () => {},
        disabled: true,
      }}
      cols={9}
      selectable
      toolbar={{ filterRows: [["sm:w-[150px]"]], mobileExport: "search" }}
    />
  );
}
