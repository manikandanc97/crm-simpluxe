import React from "react";
import { CRMPageContainer } from "@/shared/components/crm";
import { Skeleton } from "@/shared/ui/skeleton";

export default function ProjectDetailLoading() {
  return (
    <CRMPageContainer>
      <div className="space-y-5">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-10 w-96" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    </CRMPageContainer>
  );
}
