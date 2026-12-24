import React from "react";
import { Users, UserPlus, Upload } from "lucide-react";
import { PageLoadingState } from "@/shared/components/crm/PageFeedbackStates";

export function LeadsSkeleton() {
  return (
    <PageLoadingState
      title="Leads"
      description="Manage leads, customers, and companies in one unified view."
      icon={Users}
      secondaryActions={[
        {
          label: "Bulk Upload",
          icon: Upload,
          onClick: () => {},
          disabled: true,
          variant: "outline",
        },
      ]}
      primaryAction={{
        label: "Add Lead",
        icon: UserPlus,
        onClick: () => {},
        disabled: true,
      }}
      rows={10}
      cols={8}
      hasAvatar={true}
    />
  );
}


