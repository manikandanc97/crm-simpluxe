"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ListChecks,
  ArrowLeft,
  ChevronRight,
  CircleDollarSign,
  Lock,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useCurrency } from "@/shared/hooks/use-currency";
import {
  useProjectDetail,
  useTransitionProjectStatus,
} from "@/shared/hooks/use-projects";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { Progress } from "@/shared/ui/progress";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/shared/ui/dropdown-menu";
import type { ProjectStatus } from "@/shared/types/project";
import {
  ProjectPaymentBadge,
  ProjectStatusBadge,
} from "./ProjectBadges";
import { ProjectFormDialog } from "./ProjectFormDialog";
import {
  CloseProjectDialog,
  ReopenProjectDialog,
} from "./ProjectCloseReopenDialogs";
import { ProjectOverviewTab } from "./ProjectOverviewTab";
import { ProjectPaymentsTab } from "./ProjectPaymentsTab";
import {
  ALLOWED_PROJECT_TRANSITIONS,
  getPaymentProgressPercent,
  PROJECT_STATUS_META,
} from "../utils/project-display";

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
  const [closeOpen, setCloseOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [openPaymentForm, setOpenPaymentForm] = useState(false);

  const { data: project, isLoading, isError, error, refetch } =
    useProjectDetail(projectId);
  const statusMutation = useTransitionProjectStatus(projectId);

  if (isLoading) {
    return (
      <div className="space-y-5 p-4 sm:p-6">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-10 w-96" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !project) {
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
  const canCloseOrReopen = isClosed
    ? hasPermission(PERMISSIONS.PROJECTS_REOPEN)
    : hasPermission(PERMISSIONS.PROJECTS_CLOSE);
  const nextStatuses = ALLOWED_PROJECT_TRANSITIONS[project.status] ?? [];

  return (
    <div className={`flex h-full min-h-0 flex-col gap-3 ${inModal ? "overflow-hidden p-4 sm:p-5" : ""}`}>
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
      <div className="shrink-0 rounded-xl border border-border bg-card p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canViewFinancials && canManagePayments && !isClosed && <Button size="sm" onClick={() => setOpenPaymentForm(true)}><CircleDollarSign className="mr-1.5 size-3.5" />Record Payment</Button>}
          {canEdit && !isClosed && (
            <Button
              variant="outline"
              size="sm"
              className="font-semibold"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="size-3.5 mr-1.5" />
              Edit Project
            </Button>
          )}
          {(canTransition && !isClosed && nextStatuses.length > 0 || canCloseOrReopen) && <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon-sm" variant="outline" aria-label="More project actions"><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
            {canTransition && !isClosed && nextStatuses.map((s) => <DropdownMenuItem key={s} disabled={statusMutation.isPending} onSelect={() => statusMutation.mutate({ status: s as ProjectStatus })}><ListChecks className="size-3.5 shrink-0" aria-hidden="true" />Change status · {PROJECT_STATUS_META[s].label}</DropdownMenuItem>)}
            {canCloseOrReopen && !isClosed && <DropdownMenuItem onSelect={() => setCloseOpen(true)}><Lock className="size-4" />Close Project</DropdownMenuItem>}
            {canCloseOrReopen && isClosed && <DropdownMenuItem onSelect={() => setReopenOpen(true)}><RotateCcw className="size-4" />Reopen Project</DropdownMenuItem>}
          </DropdownMenuContent></DropdownMenu>}
        </div>
      </div>

      {canViewFinancials && project.financials && <FinancialOverview project={project} formatCurrency={formatCurrency} />}

      {/* Single-screen Payment & Project Details (70 / 30 split on desktop) */}
      <div className={`${inModal ? "min-h-0 flex-1 overflow-y-auto custom-scrollbar pr-0.5" : ""}`}>
        <div className={`grid grid-cols-1 gap-5 items-start ${canViewFinancials ? "lg:grid-cols-10" : ""}`}>
          {canViewFinancials && (
            <div className="min-w-0 lg:col-span-7">
              <ProjectPaymentsTab
                project={project}
                enabled={canViewFinancials}
                canManage={canManagePayments && !isClosed}
                openRecordPayment={openPaymentForm}
                onRecordPaymentOpenChange={setOpenPaymentForm}
              />
            </div>
          )}

          <div className={`min-w-0 ${canViewFinancials ? "lg:col-span-3" : ""}`}>
            <ProjectOverviewTab
              project={project}
              canViewFinancials={canViewFinancials}
              canEdit={canEdit}
            />
          </div>
        </div>
      </div>

      {/* Dialogs */}
      <ProjectFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        project={project}
        canEditFinancials={canViewFinancials}
      />

      <CloseProjectDialog
        open={closeOpen}
        onOpenChange={setCloseOpen}
        project={project}
      />

      <ReopenProjectDialog
        open={reopenOpen}
        onOpenChange={setReopenOpen}
        project={project}
      />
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
      className="shrink-0 rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3.5"
      aria-label="Project financial overview"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <FinancialMetric label="Contract Value" value={amount(fin.contractValue)} />
        <FinancialMetric label="Total Received" value={amount(fin.receivedAmount)} green />
        <FinancialMetric label="Remaining Balance" value={amount(fin.remainingContractAmount)} />
      </div>
      {progress !== null && (
        <div className="flex items-center gap-3 pt-0.5">
          <Progress value={progress} className="h-2 flex-1" />
          <span className="text-xs font-medium tabular-nums text-muted-foreground shrink-0">
            {progress}% received
          </span>
        </div>
      )}
    </section>
  );
}
function FinancialMetric({ label, value, green = false }: { label: string; value: string; green?: boolean }) {
  return (
    <div
      className={`min-w-0 rounded-lg border px-3.5 py-2.5 ${
        green
          ? "border-emerald-500/25 bg-emerald-500/5"
          : "border-border/70 bg-muted/25"
      }`}
    >
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={`mt-1 truncate text-base sm:text-lg font-bold tracking-tight tabular-nums ${
          green ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
