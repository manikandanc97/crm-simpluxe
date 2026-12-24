import { Card, CardContent, CardHeader } from "@/shared/ui/card";
import { Skeleton } from "@/shared/ui/skeleton";
import { cn } from "@/shared/lib/utils";

export function ProjectDetailSkeleton({ inModal }: { inModal?: boolean } = {}) {
  return (
    <div className={cn("flex h-full min-h-0 flex-col gap-3", inModal && "overflow-hidden p-4 sm:p-5")} aria-busy="true">
      <span role="status" className="sr-only">Loading project details</span>
      <Skeleton className="h-4 w-56 max-w-full" />
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-3 sm:p-4 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-4 w-40" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-24" />
        </div>
      </div>
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-3.5"><Skeleton className="h-5 w-36" /></CardHeader>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex items-start gap-3">
              <Skeleton className="size-8 shrink-0 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-28" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function ProjectFormSkeleton({ editing = false }: { editing?: boolean } = {}) {
  return (
    <div className="max-w-4xl space-y-5 rounded-xl border border-border/80 bg-card p-4 sm:p-6 md:p-8" aria-busy="true">
      <span role="status" className="sr-only">Loading project form</span>
      {editing ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <ProjectFieldSkeleton className="sm:col-span-2" />
          <ProjectFieldSkeleton />
          <ProjectFieldSkeleton />
        </div>
      ) : (
        <>
          <div className="space-y-4">
            <Skeleton className="h-5 w-40" />
            <ProjectFieldSkeleton />
            <ProjectFieldSkeleton />
          </div>
          <div className="space-y-4 border-t border-border/70 pt-6">
            <Skeleton className="h-5 w-40" />
            <div className="grid gap-4 sm:grid-cols-3">
              <ProjectFieldSkeleton />
              <ProjectFieldSkeleton />
              <ProjectFieldSkeleton />
            </div>
          </div>
        </>
      )}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Skeleton className="h-9 w-20" />
        <Skeleton className="h-9 w-28" />
      </div>
    </div>
  );
}

function ProjectFieldSkeleton({ className }: { className?: string } = {}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Skeleton className="h-3.5 w-24" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}
