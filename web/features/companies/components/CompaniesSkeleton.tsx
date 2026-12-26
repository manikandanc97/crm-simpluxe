import React from "react";
import { Building2, Plus } from "lucide-react";
import { PageLoadingState } from "@/shared/components/crm/PageFeedbackStates";

export function CompaniesSkeleton() {
  return (
    <PageLoadingState
      title="Contacts"
      description="Manage B2B accounts, track pipeline value, and view customer health at the company level."
      icon={Building2}
      primaryAction={{
        label: "Create Company",
        icon: Plus,
        onClick: () => {},
        disabled: true,
      }}
      cols={6}
      selectable
      primaryColumnClassName="min-w-60"
      toolbar={{ filterRows: [["sm:w-[130px]", "sm:w-[150px]"]], mobileExport: "filters" }}
    />
  );
}


