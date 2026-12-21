import React from "react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { Skeleton } from "@/shared/ui/skeleton";

export function WorkspaceSettingsSkeleton() {
  return (
    <div className="space-y-4">
      <CRMCard hoverable={false} className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Skeleton className="size-14 rounded-xl shrink-0" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <Skeleton className="h-8 w-28 rounded-md" />
        </div>
      </CRMCard>

      <CRMCard hoverable={false} className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-64" />
          </div>
          <Skeleton className="h-8 w-24 rounded-md" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      </CRMCard>
    </div>
  );
}

export function SecuritySettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5 pb-1">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-80" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* 2FA Card */}
        <CRMCard className="p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border/40">
            <div className="flex items-center gap-3">
              <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>

          <div className="p-4 rounded-xl border border-border/60 bg-muted/20 space-y-3">
            <Skeleton className="h-4 w-52" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>

          <div className="pt-2">
            <Skeleton className="h-8.5 w-28 rounded-lg" />
          </div>
        </CRMCard>

        {/* Org Policy Card */}
        <CRMCard className="p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border/40">
            <div className="flex items-center gap-3">
              <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-44" />
              </div>
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
          </div>
        </CRMCard>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Notification Card */}
        <CRMCard className="p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border/40">
            <div className="flex items-center gap-3">
              <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
          </div>
          <div className="p-4 rounded-xl border border-border/60 bg-muted/20 flex items-center justify-between">
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-2.5 w-56" />
            </div>
            <Skeleton className="h-5 w-9 rounded-full" />
          </div>
        </CRMCard>

        {/* Privacy Card */}
        <CRMCard className="p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border/40">
            <div className="flex items-center gap-3">
              <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
          </div>
          <div className="p-4 rounded-xl border border-border/60 bg-muted/20 flex items-center justify-between">
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-2.5 w-56" />
            </div>
            <Skeleton className="h-8.5 w-28 rounded-lg" />
          </div>
        </CRMCard>
      </div>
    </div>
  );
}

