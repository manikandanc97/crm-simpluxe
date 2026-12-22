"use client";

import { FolderKanban } from "lucide-react";
import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { Skeleton } from "@/shared/ui/skeleton";

export default function EditProjectLoading() {
  return (
    <CRMPageContainer>
      <CRMPageHeader
        title="Edit Project"
        subtitle="Update project details, timeline, owner, and contract terms."
        icon={FolderKanban}
        badge="Editing"
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Projects", href: "/projects" },
          { label: "Edit" },
        ]}
      />

      <div className="bg-card border border-border/80 rounded-xl p-4 sm:p-6 md:p-8 max-w-4xl shadow-xs space-y-6">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-10 w-full" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
        <Skeleton className="h-24 w-full" />
      </div>
    </CRMPageContainer>
  );
}
