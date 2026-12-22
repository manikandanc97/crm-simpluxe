import React from "react";
import { CRMPageContainer } from "@/shared/components/crm";
import { ProjectDetailClient } from "@/features/projects/components/ProjectDetailClient";

export const metadata = {
  title: "Project Details | Simpluxe CRM",
  description: "View project progress, milestones, tasks, invoices, and activity.",
};

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { id } = await params;
  const resolvedSearchParams = await searchParams;
  const initialTab = resolvedSearchParams.tab === "payments" ? "payments" : "overview";

  return (
    <CRMPageContainer>
      <ProjectDetailClient projectId={id} initialTab={initialTab} />
    </CRMPageContainer>
  );
}
