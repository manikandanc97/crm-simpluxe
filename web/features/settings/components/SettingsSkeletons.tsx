import React from "react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { Skeleton } from "@/shared/ui/skeleton";

export function WorkspaceSettingsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <span role="status" className="sr-only">Loading settings</span>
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
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-4 w-44 max-w-full" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <Skeleton className="h-8 w-24 shrink-0" />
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

export function NotificationSettingsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <span role="status" className="sr-only">Loading notification settings</span>
      {[4, 6].map((count) => (
        <CRMCard key={count} hoverable={false} className="space-y-3 p-4 sm:p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-52 max-w-full" />
          <div className="divide-y divide-border">
            {Array.from({ length: count }, (_, index) => (
              <div key={index} className="flex items-center justify-between gap-3 py-3">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-36 sm:w-56" />
                </div>
                <Skeleton className="h-5 w-9 rounded-full" />
              </div>
            ))}
          </div>
        </CRMCard>
      ))}
    </div>
  );
}

export function CRMSettingsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 py-1 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
      <span role="status" className="sr-only">Loading CRM settings</span>
      {Array.from({ length: 8 }, (_, index) => (
        <CRMCard key={index} hoverable={false} className="flex flex-col gap-3 p-4">
          <div className="flex items-start gap-3">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-28 max-w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
          <Skeleton className="mt-auto h-8 w-full" />
        </CRMCard>
      ))}
    </div>
  );
}

export function DemoSettingsSkeleton() {
  return (
    <CRMCard hoverable={false} className="space-y-6" aria-busy="true">
      <span role="status" className="sr-only">Loading demo management settings</span>
      <div className="space-y-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-9 w-32" />
    </CRMCard>
  );
}

export function SecuritySettingsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <span role="status" className="sr-only">Loading security settings</span>
      <div className="space-y-1.5 pb-1">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-80 max-w-full" />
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

export function BackupSettingsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <span role="status" className="sr-only">Loading backup settings</span>
      {[1, 2, 3].map((card) => (
        <CRMCard key={card} hoverable={false} className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
            <Skeleton className="h-8 w-32 rounded-md shrink-0" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-border pt-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-28" />
              </div>
            ))}
          </div>
        </CRMCard>
      ))}
    </div>
  );
}

