"use client";

import { FolderKanban } from "lucide-react";
import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { ProjectFormSkeleton } from "@/features/projects/components/ProjectSkeletons";

export default function NewProjectLoading() {
  return (
    <CRMPageContainer>
      <CRMPageHeader
        title="New Project"
        subtitle="Create a delivery project linked to an existing CRM deal."
        icon={FolderKanban}
        badge="New"
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Projects", href: "/projects" },
          { label: "New Project" },
        ]}
      />

      <ProjectFormSkeleton />
    </CRMPageContainer>
  );
}
