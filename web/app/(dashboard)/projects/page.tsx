import React from "react";
import { redirect } from "next/navigation";
import { ProjectsPageClient } from "@/features/projects/components/ProjectsPageClient";

export const metadata = {
  title: "Projects | Simpluxe CRM",
  description: "Track project delivery, milestones, billing, and payments.",
};

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string | string[]; tab?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialProjectId =
    typeof params.project === "string" ? params.project : null;

  if (initialProjectId) {
    const tabQuery = params.tab === "payments" ? "?tab=payments" : "";
    redirect(`/projects/${encodeURIComponent(initialProjectId)}${tabQuery}`);
  }

  return <ProjectsPageClient />;
}
