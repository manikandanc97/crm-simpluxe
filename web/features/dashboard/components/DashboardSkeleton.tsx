import React from "react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { CardContent, CardHeader } from "@/shared/ui/card";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  MetricCardSkeleton,
  DashboardWidgetSkeleton,
} from "@/shared/components/skeletons";

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4 sm:gap-5 w-full" aria-busy="true">
      <span role="status" className="sr-only">Loading dashboard</span>
      {/* Hero Banner Skeleton */}
      <div className="rounded-2xl bg-card p-5 sm:p-6 lg:p-7 min-h-[140px] border border-border flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-3 flex-1">
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-8 w-64 max-w-full md:w-80 rounded-md" />
          <Skeleton className="h-4 w-72 max-w-full md:w-96 rounded-md" />
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Skeleton className="h-10 w-32 rounded-xl" />
          <Skeleton className="h-10 w-32 rounded-xl" />
        </div>
      </div>

      {/* Timeframe & Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {["Today", "Week", "Month", "Year"].map((t) => (
            <Skeleton key={t} className="h-7 w-14 rounded-sm" />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-9 w-28 rounded-md" />
        </div>
      </div>

      {/* 4 Pastel KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <MetricCardSkeleton />
        <MetricCardSkeleton />
        <MetricCardSkeleton />
        <MetricCardSkeleton />
      </div>

      {/* Charts + Operational Grid Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4 sm:gap-5">
        <div className="xl:col-span-3 flex flex-col gap-4 sm:gap-5">
          {/* Revenue Chart Skeleton */}
          <CRMCard noPadding className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between p-5 pb-2">
              <div className="flex items-center gap-3">
                <Skeleton className="w-9 h-9 rounded-2xl shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-44" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-2">
              <Skeleton className="h-[260px] sm:h-[300px] w-full rounded-xl" />
            </CardContent>
          </CRMCard>

          {/* Pipeline Summary Skeleton */}
          <CRMCard noPadding className="flex flex-col overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between p-5 pb-3">
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-8 rounded-lg shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-40" />
                </div>
              </div>
              <Skeleton className="h-8 w-16 rounded-md" />
            </CardHeader>
            <CardContent className="p-5 pt-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 w-full rounded-lg" />
                ))}
              </div>
            </CardContent>
          </CRMCard>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <DashboardWidgetSkeleton rows={3} />
            <DashboardWidgetSkeleton rows={3} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <DashboardWidgetSkeleton rows={3} />
            <DashboardWidgetSkeleton rows={3} />
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="flex flex-col gap-4 sm:gap-5 w-full xl:sticky xl:top-5 self-start">
          {/* Revenue Target Skeleton */}
          <CRMCard noPadding className="overflow-hidden">
            <CardHeader className="flex flex-row items-center gap-3 p-5 pb-3">
              <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-36" />
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-2 space-y-4">
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-2.5 w-full rounded-full" />
              <div className="grid grid-cols-2 gap-3">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            </CardContent>
          </CRMCard>

          {/* Calendar Skeleton */}
          <CRMCard noPadding className="flex flex-col overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between p-5 border-b border-border/40">
              <div className="flex items-center gap-3">
                <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-2.5 w-14" />
                </div>
              </div>
              <Skeleton className="h-7 w-16 rounded-lg" />
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 28 }).map((_, i) => (
                  <Skeleton key={i} className="h-7 w-full rounded-md" />
                ))}
              </div>
            </CardContent>
          </CRMCard>
        </div>
      </div>
    </div>
  );
}
