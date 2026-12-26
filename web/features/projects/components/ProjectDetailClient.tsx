"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  CheckCircle2,
  CircleDashed,
  Eye,
  ArrowLeft,
  ChevronRight,
  CircleDollarSign,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { ProjectDetailSkeleton } from "./ProjectSkeletons";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useCurrency } from "@/shared/hooks/use-currency";
import {
  useProjectDetail,
  useTransitionProjectStatus,
} from "@/shared/hooks/use-projects";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { Progress } from "@/shared/ui/progress";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import type { ProjectStatus } from "@/shared/types/project";
import {
  ProjectPaymentBadge,
  ProjectStatusBadge,
} from "./ProjectBadges";
import { ProjectOverviewTab } from "./ProjectOverviewTab";
import { ProjectStatusHistoryCard } from "./ProjectStatusHistoryCard";

const ProjectPaymentsTab = dynamic(
  () => import("./ProjectPaymentsTab").then((mod) => ({ default: mod.ProjectPaymentsTab })),
  {
    loading: () => (
      <div className="h-full rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-4" aria-busy="true">
        <span role="status" className="sr-only">Loading project payments</span>
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-8 w-28" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      </div>
    ),
  }
);

const ProjectFormDialog = dynamic(
  () => import("./ProjectFormDialog").then((mod) => ({ default: mod.ProjectFormDialog })),
  { ssr: false }
);

const ReopenProjectDialog = dynamic(
  () => import("./ProjectCloseReopenDialogs").then((mod) => ({ default: mod.ReopenProjectDialog })),
  { ssr: false }
);

const ProjectStatusTransitionDialog = dynamic(
  () => import("./ProjectStatusTransitionDialog").then((mod) => ({ default: mod.ProjectStatusTransitionDialog })),
  { ssr: false }
);
import {
  ALLOWED_PROJECT_TRANSITIONS,
  getPaymentProgressPercent,
} from "../utils/project-display";

const STATUS_ACTION_CONFIG: Record<
  Exclude<ProjectStatus, "CLOSED">,
  {
    label: string;
    icon: typeof CheckCircle2;
    className: string;
  }
> = {
  COMPLETED: {
    label: "Complete Project",
    icon: CheckCircle2,
    className:
      "text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700 focus:bg-emerald-500/10 focus:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 dark:focus:text-emerald-300",
  },
  IN_PROGRESS: {
    label: "In Progress",
    icon: PlayCircle,
    className:
      "text-blue-600 hover:bg-blue-500/10 hover:text-blue-700 focus:bg-blue-500/10 focus:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 dark:focus:text-blue-300",
  },
  CLIENT_REVIEW: {
    label: "Client Review",
    icon: Eye,
    className:
      "text-violet-600 hover:bg-violet-500/10 hover:text-violet-700 focus:bg-violet-500/10 focus:text-violet-700 dark:text-violet-400 dark:hover:text-violet-300 dark:focus:text-violet-300",
  },
  ON_HOLD: {
    label: "On Hold",
    icon: PauseCircle,
    className:
      "text-amber-600 hover:bg-amber-500/10 hover:text-amber-700 focus:bg-amber-500/10 focus:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300 dark:focus:text-amber-300",
  },
  NOT_STARTED: {
    label: "Not Started",
    icon: CircleDashed,
    className:
      "text-slate-600 hover:bg-slate-500/10 hover:text-slate-700 focus:bg-slate-500/10 focus:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300 dark:focus:text-slate-300",
  },
  CANCELLED: {
    label: "Cancel Project",
    icon: XCircle,
    className:
      "text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 focus:bg-rose-500/10 focus:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 dark:focus:text-rose-300",
  },
};

export function ProjectDetailClient({
  projectId,
  initialTab: _initialTab = "overview",
  inModal = false,
}: {
  projectId: string;
  initialTab?: "overview" | "payments";
  inModal?: boolean;
}) {
  const { hasPermission } = useAuth();
  const { formatCurrency } = useCurrency();

  const [editOpen, setEditOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [openPaymentForm, setOpenPaymentForm] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<ProjectStatus | null>(null);

  const { data: project, isPending, error, refetch } =
    useProjectDetail(projectId);
  const statusMutation = useTransitionProjectStatus(projectId);

  if (isPending) {
    return <ProjectDetailSkeleton inModal={inModal} />;
  }

  if (!project) {
    return (
      <div className="p-4 sm:p-6 space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/projects">
            <ArrowLeft className="size-4 mr-1.5" />
            Back to Projects
          </Link>
        </Button>
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 space-y-3">
          <h2 className="text-base font-semibold text-destructive">
            Unable to load project
          </h2>
          <p className="text-sm text-muted-foreground">
            {error instanceof Error
              ? error.message
              : "This project could not be found or you do not have permission to view it."}
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-3.5 h-3.5" />
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  const canViewFinancials = Boolean(project.canViewFinancials ?? project.financials);
  const isClosed = project.status === "CLOSED";
  const canEdit = hasPermission(PERMISSIONS.PROJECTS_UPDATE);
  const canTransition = hasPermission(PERMISSIONS.PROJECTS_TRANSITION);
  const canManagePayments = hasPermission(PERMISSIONS.INVOICES_PAYMENT);
  const canReopen = isClosed && hasPermission(PERMISSIONS.PROJECTS_REOPEN);
  const nextStatuses = ALLOWED_PROJECT_TRANSITIONS[project.status] ?? [];
  const regularStatuses = nextStatuses.filter((s) => s !== "COMPLETED" && s !== "CANCELLED" && s !== "CLOSED");
  const canComplete = canTransition && !isClosed && nextStatuses.includes("COMPLETED");
  const canCancel = canTransition && !isClosed && nextStatuses.includes("CANCELLED");
  const hasMenuActions = (canTransition && !isClosed && nextStatuses.length > 0) || canReopen;

  return (
    <div className={`flex h-full min-h-0 flex-col gap-4 ${inModal ? "overflow-hidden p-4 sm:p-5" : ""}`}>
      {/* Breadcrumbs */}
      <nav
        aria-label="Breadcrumb"
        className={`flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground ${
          inModal ? "pr-8" : ""
        }`}
      >
        <Link href="/" className="hover:text-foreground transition-colors">
          Dashboard
        </Link>
        <ChevronRight className="size-3.5 shrink-0" />
        <Link href="/projects" className="hover:text-foreground transition-colors">
          Projects
        </Link>
        <ChevronRight className="size-3.5 shrink-0" />
        <span className="font-medium text-foreground truncate max-w-xs sm:max-w-md">
          {project.name}
        </span>
      </nav>

      {/* Header */}
      <div className="shrink-0 rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="crm-type-h1 text-foreground">
              {project.name}
            </h1>
            <ProjectStatusBadge status={project.status} />
            {canViewFinancials && project.financials && (
              <ProjectPaymentBadge status={project.financials.paymentStatus} />
            )}
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {project.company?.name || project.customer?.name || "No client linked"}
            {project.deal?.name ? ` • Deal: ${project.deal.name}` : ""}
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto lg:shrink-0">
          {canViewFinancials && canManagePayments && !isClosed && (
            <Button
              size="sm"
              className="flex-1 gap-1.5 font-semibold sm:flex-none"
              onClick={() => setOpenPaymentForm(true)}
            >
              <CircleDollarSign className="size-3.5" aria-hidden="true" />
              <span>Record Payment</span>
            </Button>
          )}
          {canEdit && !isClosed && (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 gap-1.5 font-semibold sm:flex-none"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              <span>Edit Project</span>
            </Button>
          )}
          {hasMenuActions && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="outline"
                  className="shrink-0"
                  aria-label="More project actions"
                >
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                {canComplete && (() => {
                  const cfg = STATUS_ACTION_CONFIG.COMPLETED;
                  const Icon = cfg.icon;
                  return (
                    <DropdownMenuItem
                      variant="custom"
                      disabled={statusMutation.isPending}
                      onSelect={() => setPendingStatus("COMPLETED")}
                      className={`font-medium ${cfg.className}`}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {cfg.label}
                    </DropdownMenuItem>
                  );
                })()}
                {canTransition && !isClosed && regularStatuses.map((s) => {
                  const cfg = STATUS_ACTION_CONFIG[s as Exclude<ProjectStatus, "CLOSED">];
                  const Icon = cfg.icon;
                  return (
                    <DropdownMenuItem
                      key={s}
                      variant="custom"
                      disabled={statusMutation.isPending}
                      onSelect={() => setPendingStatus(s as ProjectStatus)}
                      className={cfg.className}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {cfg.label}
                    </DropdownMenuItem>
                  );
                })}
                {canCancel && (canComplete || regularStatuses.length > 0) && (
                  <DropdownMenuSeparator />
                )}
                {canCancel && (() => {
                  const cfg = STATUS_ACTION_CONFIG.CANCELLED;
                  const Icon = cfg.icon;
                  return (
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={statusMutation.isPending}
                      onSelect={() => setPendingStatus("CANCELLED")}
                      className={cfg.className}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {cfg.label}
                    </DropdownMenuItem>
                  );
                })()}
                {canReopen && (
                  <DropdownMenuItem onSelect={() => setReopenOpen(true)}>
                    <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
                    Reopen Project
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* 2x2 Balanced Bento Grid */}
      <div className={`${inModal ? "min-h-0 flex-1 overflow-y-auto custom-scrollbar pr-0.5" : ""}`}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.55fr_1fr] items-stretch">
          {canViewFinancials && project.financials && (
            <div className="min-w-0">
              <FinancialOverview project={project} formatCurrency={formatCurrency} />
            </div>
          )}

          <div className={`min-w-0 ${canViewFinancials && project.financials ? "" : "lg:col-span-2"}`}>
            <ProjectOverviewTab
              project={project}
              canViewFinancials={canViewFinancials}
              canEdit={canEdit}
            />
          </div>

          <div className={`min-w-0 ${canViewFinancials ? "" : "lg:col-span-2"}`}>
            <ProjectStatusHistoryCard project={project} />
          </div>

          {canViewFinancials && (
            <div className="min-w-0">
              <ProjectPaymentsTab
                project={project}
                enabled={canViewFinancials}
                canManage={canManagePayments && !isClosed}
                openRecordPayment={openPaymentForm}
                onRecordPaymentOpenChange={setOpenPaymentForm}
              />
            </div>
          )}
        </div>
      </div>

      {/* Dialogs */}
      {editOpen && (
        <ProjectFormDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          project={project}
          canEditFinancials={canViewFinancials}
        />
      )}

      {reopenOpen && (
        <ReopenProjectDialog
          open={reopenOpen}
          onOpenChange={setReopenOpen}
          project={project}
        />
      )}

      {Boolean(pendingStatus) && (
        <ProjectStatusTransitionDialog
          open={Boolean(pendingStatus)}
          targetStatus={pendingStatus}
          projectName={project.name}
          isPending={statusMutation.isPending}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && !statusMutation.isPending) {
              setPendingStatus(null);
            }
          }}
          onConfirm={(payload) => {
            statusMutation.mutate(payload, {
              onSuccess: () => setPendingStatus(null),
            });
          }}
        />
      )}
    </div>
  );
}

function FinancialOverview({ project, formatCurrency }: { project: NonNullable<ReturnType<typeof useProjectDetail>["data"]>; formatCurrency: (amount: number, currency?: string) => string }) {
  const fin = project.financials;
  if (!fin) return null;
  const amount = (value: string | null) => value === null ? "Not available" : formatCurrency(Number(value) || 0, fin.currency);
  const progress = getPaymentProgressPercent(fin);
  return (
    <section
      className="h-full rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-5"
      aria-label="Project financials"
    >
      <div className="space-y-4">
        <h2 className="text-base font-semibold tracking-tight text-foreground">
          Project financials
        </h2>

        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Contract value
            </p>
            <p className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums truncate">
              {amount(fin.contractValue)}
            </p>
          </div>
          {progress !== null && (
            <span className="inline-flex items-center rounded-md bg-emerald-500/12 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
              {progress}% collected
            </span>
          )}
        </div>

        {progress !== null && (
          <Progress
            value={progress}
            aria-label={`Payment collected: ${progress}%`}
            className="h-2.5 w-full bg-muted"
          />
        )}
      </div>

      <div className="grid grid-cols-2 divide-x divide-border/70 border-t border-border/60 pt-4">
        <div className="pr-4 min-w-0">
          <p className="text-xs font-medium text-muted-foreground">
            Total received
          </p>
          <p className="mt-1 truncate text-lg sm:text-xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">
            {amount(fin.receivedAmount)}
          </p>
        </div>
        <div className="pl-4 min-w-0">
          <p className="text-xs font-medium text-muted-foreground">
            Remaining balance
          </p>
          <p className="mt-1 truncate text-lg sm:text-xl font-bold tracking-tight text-foreground tabular-nums">
            {amount(fin.remainingContractAmount)}
          </p>
        </div>
      </div>
    </section>
  );
}
