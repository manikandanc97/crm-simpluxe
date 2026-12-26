"use client";

import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { Skeleton } from "@/shared/ui/skeleton";
import SettingsHeader from "./SettingsHeader";
import { WorkspaceSettingsSkeleton } from "./SettingsSkeletons";

export function SettingsSkeleton() {
  return (
    <CRMPageContainer>
      <div className="shrink-0 space-y-4">
        <SettingsHeader activeSection="profile" />
        <div className="flex items-center gap-1 overflow-hidden border-b border-border">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex h-9 shrink-0 items-center gap-2 px-3" aria-hidden="true">
              <Skeleton className="size-4" />
              <Skeleton className="h-3 w-16" />
            </div>
          ))}
        </div>
      </div>

      <WorkspaceSettingsSkeleton />
    </CRMPageContainer>
  );
}
