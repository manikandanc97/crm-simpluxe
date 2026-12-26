import React from "react";
import { CheckSquare, Plus } from "lucide-react";
import { PageLoadingState } from "@/shared/components/crm/PageFeedbackStates";

export function TasksSkeleton() {
  return (
    <PageLoadingState
      title="Tasks"
      description="Organize your workflow, track productivity, and collaborate with your team."
      icon={CheckSquare}
      primaryAction={{
        label: "Create Task",
        icon: Plus,
        onClick: () => {},
        disabled: true,
      }}
      cols={6}
      selectable
      primaryColumnClassName="min-w-60"
      toolbar={{ filterRows: [["sm:w-[140px]", "sm:w-[150px]"]], mobileExport: "filters" }}
    />
  );
}
