import { Skeleton } from "@/shared/ui/skeleton";

export function NotificationRowsSkeleton() {
  return (
    <div className="divide-y divide-border/40" aria-busy="true">
      <span className="sr-only" role="status">Loading notifications</span>
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex items-start gap-4 p-4 sm:px-5">
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}
