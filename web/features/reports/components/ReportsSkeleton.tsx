"use client";

import { BarChart3 } from "lucide-react";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { CRMPageHeader } from "@/shared/components/crm/CRMPageHeader";
import { CRMMetricsGrid } from "@/shared/components/crm/CRMMetricsGrid";
import { MetricCardSkeleton, TableSkeleton } from "@/shared/components/skeletons";
import { Skeleton } from "@/shared/ui/skeleton";

export function ReportsSkeleton() {
  return (
    <CRMPageContainer>
      <CRMPageHeader
        title="Reports & Analytics"
        description="Comprehensive breakdown of your sales performance and team efficiency."
        icon={BarChart3}
        rightContent={
          <div className="flex w-full items-center gap-2 sm:w-auto" aria-hidden="true">
            <Skeleton className="h-9 flex-1 sm:w-28 sm:flex-none" />
            <Skeleton className="h-9 flex-1 sm:w-20 sm:flex-none" />
          </div>
        }
      />
      <ReportsContentSkeleton />
    </CRMPageContainer>
  );
}

export function ReportsContentSkeleton() {
  return (
    <>
      <span role="status" className="sr-only">Loading reports</span>
      {/* 4 Metric Cards */}
      <CRMMetricsGrid cols={4} className="grid-cols-2 gap-2.5 sm:gap-4">
        <MetricCardSkeleton />
        <MetricCardSkeleton />
        <MetricCardSkeleton />
        <MetricCardSkeleton />
      </CRMMetricsGrid>

      {/* Row 2: Revenue Trend & Goal Progress */}
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 sm:gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 min-h-[350px] flex flex-col crm-card p-6">
          <Skeleton className="h-6 w-36 mb-4" />
          <Skeleton className="flex-1 w-full rounded-xl" />
        </div>
        <div className="lg:col-span-5 min-h-[350px] flex flex-col crm-card p-6">
          <Skeleton className="h-6 w-32 mb-4" />
          <div className="space-y-4 flex-1">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-3 w-full rounded-full" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        </div>
      </div>

      {/* Row 3: Lead Sources & Sales Activities */}
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 sm:gap-5 lg:grid-cols-2">
        <div className="min-h-[296px] flex flex-col crm-card p-6">
          <Skeleton className="h-6 w-32 mb-4" />
          <Skeleton className="flex-1 w-full rounded-xl" />
        </div>
        <div className="min-h-[296px] flex flex-col crm-card p-6">
          <Skeleton className="h-6 w-32 mb-4" />
          <div className="space-y-4 flex-1 justify-center flex flex-col">
            <Skeleton className="h-4 w-full rounded-full" />
            <Skeleton className="h-4 w-full rounded-full" />
            <Skeleton className="h-4 w-full rounded-full" />
          </div>
        </div>
      </div>

      {/* Row 4: Top Customers, Recent Activity, Upcoming Actions */}
      <div className="grid grid-cols-1 items-stretch gap-4 sm:gap-5 md:grid-cols-3">
        <div className="min-h-[260px] flex flex-col crm-card p-6">
          <Skeleton className="h-5 w-28 mb-4" />
          <div className="space-y-3">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        </div>
        <div className="min-h-[260px] flex flex-col crm-card p-6">
          <Skeleton className="h-5 w-28 mb-4" />
          <div className="space-y-3">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        </div>
        <div className="min-h-[260px] flex flex-col crm-card p-6">
          <Skeleton className="h-5 w-28 mb-4" />
          <div className="flex-1 flex flex-col items-center justify-center space-y-2">
            <Skeleton className="h-12 w-12 rounded-full" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-40" />
          </div>
        </div>
      </div>

      {/* Row 5: Team Performance */}
      <div className="w-full">
        <TableSkeleton rows={5} cols={5} showPagination={false} bordered />
      </div>
    </>
  );
}

