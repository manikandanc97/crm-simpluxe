"use client";

import { FolderKanban } from "lucide-react";
import { CRMPageContainer, CRMPageHeader, CRMTableCard } from "@/shared/components/crm";
import { PaginationSkeleton, TableSkeleton, ToolbarSkeleton } from "@/shared/components/skeletons";
import { ProjectsSummaryFooter } from "@/features/projects/components/ProjectsKpiCards";

export default function Loading() {
  return (
    <CRMPageContainer twoStageScroll>
      <span role="status" className="sr-only">Loading projects</span>
      <CRMPageHeader
        title="Projects"
        description="Track delivery status, milestones, billing, and collections across client engagements."
        icon={FolderKanban}
      />
      <CRMTableCard>
        <ToolbarSkeleton />
        <TableSkeleton cols={7} hasAvatar={false} showPagination={false} />
        <ProjectsSummaryFooter canViewFinancials loading />
        <PaginationSkeleton className="border-t-0" />
      </CRMTableCard>
    </CRMPageContainer>
  );
}
