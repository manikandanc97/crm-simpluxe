"use client";

import { FolderKanban } from "lucide-react";
import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { ProjectFormSkeleton } from "@/features/projects/components/ProjectSkeletons";

export default function Loading() {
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
      <ProjectFormSkeleton editing />
    </CRMPageContainer>
  );
}
