import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { Skeleton } from "@/shared/ui/skeleton";
import { NotificationRowsSkeleton } from "./NotificationRowsSkeleton";

export default function Loading() {
  return (
    <CRMPageContainer twoStageScroll>
      <div className="flex shrink-0 flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Notification Center</h1>
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
            Real-time feed of leads, deals, automated tasks, invoices, and system security alerts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-8.5 w-20" />
          <Skeleton className="h-8.5 w-24" />
          <Skeleton className="h-8.5 w-24" />
        </div>
      </div>
      <CRMCard className="shrink-0 space-y-3 p-3 sm:p-4">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <Skeleton className="h-9 w-full max-w-md" />
          <div className="flex gap-2"><Skeleton className="h-8 w-28" /><Skeleton className="h-8 w-24" /></div>
        </div>
        <div className="flex gap-1.5 overflow-hidden pb-1">
          {Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-7 w-20 shrink-0" />)}
        </div>
      </CRMCard>
      <CRMCard className="min-h-0 flex-1 overflow-hidden p-0">
        <NotificationRowsSkeleton />
      </CRMCard>
    </CRMPageContainer>
  );
}
