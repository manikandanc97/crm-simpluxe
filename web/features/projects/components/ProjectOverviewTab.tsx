"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { useUpdateProject } from "@/shared/hooks/use-projects";
import type { ProjectRecord, ProjectTaxBasis } from "@/shared/types/project";
import { formatShortDate } from "../utils/project-display";
import { PROJECT_WORK_TYPES } from "@/shared/constants/project-work-types";

interface ProjectOverviewTabProps {
  project: ProjectRecord;
  canViewFinancials: boolean;
  canEdit: boolean;
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[120px_1fr] items-baseline gap-3 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold text-foreground min-w-0 break-words">
        {value}
      </dd>
    </div>
  );
}

export function ProjectOverviewTab({
  project,
  canViewFinancials,
  canEdit,
}: ProjectOverviewTabProps) {
  const updateMutation = useUpdateProject(project.id);
  const fin = project.financials;
  const isClosed = project.status === "CLOSED";

  const handleTaxBasisChange = (nextBasis: ProjectTaxBasis) => {
    if (nextBasis === project.taxBasis || isClosed) return;
    updateMutation.mutate({ taxBasis: nextBasis });
  };

  const workType = PROJECT_WORK_TYPES.find((work) => work === project.description) || "Not set";
  const clientName = project.company?.name || project.customer?.name || "—";
  const ownerName = project.owner?.name || project.owner?.email || "Unassigned";

  return (
    <Card className="h-full overflow-hidden shadow-xs flex flex-col">
      <CardHeader className="px-5 sm:px-6 pt-5 pb-3 space-y-0">
        <CardTitle className="text-base font-semibold tracking-tight text-foreground">
          Project details
        </CardTitle>
      </CardHeader>

      <CardContent className="px-5 sm:px-6 pb-5 pt-0 flex-1 flex flex-col justify-between gap-4">
        <dl className="divide-y divide-border/50">
          <DetailRow label="Type of work" value={workType} />
          <DetailRow
            label="Client"
            value={
              <div className="min-w-0">
                <p className="truncate">{clientName}</p>
                {project.company?.name && project.customer?.name && (
                  <p className="text-xs font-normal text-muted-foreground truncate">
                    {project.customer.name}
                  </p>
                )}
              </div>
            }
          />
          <DetailRow label="Owner" value={<span className="truncate block">{ownerName}</span>} />
          <DetailRow
            label="Originating deal"
            value={
              project.deal?.name ? (
                <Link
                  href="/deals"
                  className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline block truncate"
                >
                  {project.deal.name}
                </Link>
              ) : (
                "—"
              )
            }
          />
          <DetailRow label="Start date" value={formatShortDate(project.startDate)} />
          {project.deliveredAt && (
            <DetailRow label="Delivered" value={formatShortDate(project.deliveredAt)} />
          )}
          {project.completedAt && (
            <DetailRow label="Completed" value={formatShortDate(project.completedAt)} />
          )}
          {project.closedAt && (
            <DetailRow label="Closed" value={formatShortDate(project.closedAt)} />
          )}
        </dl>

        {canViewFinancials && fin?.taxBasisAmbiguous && (
          <div className="flex flex-col gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-foreground">
            <div className="flex items-start gap-2">
              <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold">GST Basis Needed</p>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Choose Exclusive or Inclusive of GST to confirm balances.
                </p>
              </div>
            </div>
            {canEdit && !isClosed && (
              <div className="flex items-center gap-2">
                {updateMutation.isPending && (
                  <Loader2 className="size-3.5 animate-spin text-amber-600 dark:text-amber-400" />
                )}
                <Select
                  value={project.taxBasis === "UNSPECIFIED" ? undefined : project.taxBasis}
                  onValueChange={(v) => handleTaxBasisChange(v as ProjectTaxBasis)}
                  disabled={updateMutation.isPending}
                >
                  <SelectTrigger className="w-full bg-background border-amber-500/40 h-8 text-xs">
                    <SelectValue placeholder="Select GST basis" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EXCLUSIVE_OF_TAX">Exclusive of GST</SelectItem>
                    <SelectItem value="INCLUSIVE_OF_TAX">Inclusive of GST</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
