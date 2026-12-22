"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, FolderKanban } from "lucide-react";
import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { Button } from "@/shared/ui/button";
import { useAuth } from "@/features/auth/components/auth-provider";
import { normalizeRole } from "@/shared/lib/auth/rbac";
import { ProjectForm } from "@/features/projects/components/ProjectForm";

export default function NewProjectPage() {
  const router = useRouter();
  const { user } = useAuth();
  const roleKey = normalizeRole(user?.role);

  const canCreate =
    roleKey === "SUPER_ADMIN" || roleKey === "ADMIN" || roleKey === "MANAGER";
  const canEditFinancials =
    roleKey === "SUPER_ADMIN" || roleKey === "ADMIN" || roleKey === "MANAGER";

  if (user && !canCreate) {
    return (
      <CRMPageContainer>
        <div className="p-6 sm:p-8 text-center bg-card rounded-xl border border-border/80 shadow-xs max-w-4xl space-y-4">
          <h2 className="text-xl font-bold">Access Restricted</h2>
          <p className="text-sm text-muted-foreground">
            You do not have permission to create projects.
          </p>
          <Button onClick={() => router.push("/projects")}>
            <ArrowLeft className="w-4 h-4" />
            Back to Projects
          </Button>
        </div>
      </CRMPageContainer>
    );
  }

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

      <div className="bg-card border border-border/80 rounded-xl p-4 sm:p-6 md:p-8 max-w-4xl shadow-xs">
        <ProjectForm
          canEditFinancials={canEditFinancials}
          onSuccess={(created) => router.push(`/projects/${created.id}`)}
          onCancel={() => router.push("/projects")}
        />
      </div>
    </CRMPageContainer>
  );
}
