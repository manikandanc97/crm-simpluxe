"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, FolderKanban, RefreshCw } from "lucide-react";
import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { Button } from "@/shared/ui/button";
import { ProjectFormSkeleton } from "@/features/projects/components/ProjectSkeletons";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useProjectDetail } from "@/shared/hooks/use-projects";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { ProjectForm } from "@/features/projects/components/ProjectForm";

export default function EditProjectPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const { hasPermission } = useAuth();
  const { data: project, isPending, error, refetch, isFetching } = useProjectDetail(projectId);

  if (isPending) {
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

  if (!project) {
    return (
      <CRMPageContainer>
        <div className="p-6 sm:p-8 text-center bg-card rounded-xl border border-border/80 shadow-xs max-w-4xl space-y-4">
          <h2 className="text-xl font-bold">Project Not Found</h2>
          <p className="text-sm text-muted-foreground">
            {error instanceof Error
              ? error.message
              : "This project could not be found or you do not have permission to view it."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Try again
            </Button>
            <Button onClick={() => router.push("/projects")}>
            <ArrowLeft className="w-4 h-4" />
              Back to Projects
            </Button>
          </div>
        </div>
      </CRMPageContainer>
    );
  }

  const canEdit = hasPermission(PERMISSIONS.PROJECTS_UPDATE);
  if (!canEdit) {
    return (
      <CRMPageContainer>
        <div className="p-6 sm:p-8 text-center bg-card rounded-xl border border-border/80 shadow-xs max-w-4xl space-y-4">
          <h2 className="text-xl font-bold">Access Restricted</h2>
          <p className="text-sm text-muted-foreground">
            You do not have permission to edit this project.
          </p>
          <Button onClick={() => router.push(`/projects/${project.id}`)}>
            <ArrowLeft className="w-4 h-4" />
            Back to Project
          </Button>
        </div>
      </CRMPageContainer>
    );
  }

  const canEditFinancials = Boolean(project.canViewFinancials ?? project.financials);

  return (
    <CRMPageContainer>
      <CRMPageHeader
        title={`Edit Project: ${project.name}`}
        subtitle="Update project details, timeline, owner, and contract terms."
        icon={FolderKanban}
        badge="Editing"
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Projects", href: "/projects" },
          { label: project.name, href: `/projects/${project.id}` },
          { label: "Edit" },
        ]}
      />

      <div className="bg-card border border-border/80 rounded-xl p-4 sm:p-6 md:p-8 max-w-4xl shadow-xs">
        <ProjectForm
          project={project}
          canEditFinancials={canEditFinancials}
          onSuccess={(updated) => router.push(`/projects/${updated.id}`)}
          onCancel={() => router.push(`/projects/${project.id}`)}
        />
      </div>
    </CRMPageContainer>
  );
}
