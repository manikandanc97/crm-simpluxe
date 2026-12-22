"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, FolderKanban } from "lucide-react";
import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useProjectDetail } from "@/shared/hooks/use-projects";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { ProjectForm } from "@/features/projects/components/ProjectForm";

export default function EditProjectPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const { hasPermission } = useAuth();
  const { data: project, isLoading, isError, error } = useProjectDetail(projectId);

  if (isLoading) {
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

  if (isError || !project) {
    return (
      <CRMPageContainer>
        <div className="p-6 sm:p-8 text-center bg-card rounded-xl border border-border/80 shadow-xs max-w-4xl space-y-4">
          <h2 className="text-xl font-bold">Project Not Found</h2>
          <p className="text-sm text-muted-foreground">
            {error instanceof Error
              ? error.message
              : "This project could not be found or you do not have permission to view it."}
          </p>
          <Button onClick={() => router.push("/projects")}>
            <ArrowLeft className="w-4 h-4" />
            Back to Projects
          </Button>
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
