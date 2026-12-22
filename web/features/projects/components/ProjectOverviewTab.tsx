"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  Calendar,
  BriefcaseBusiness,
  Handshake,
  Loader2,
  User,
} from "lucide-react";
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

  return (
    <div className="space-y-5">
      {/* GST UNSPECIFIED Warning */}
      {canViewFinancials && fin?.taxBasisAmbiguous && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-foreground">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">
                GST Basis is UNSPECIFIED
              </p>
              <p className="text-xs text-muted-foreground">
                Unbilled and remaining contract balances cannot be confirmed as settled until you choose Exclusive or Inclusive of GST.
              </p>
            </div>
          </div>
          {canEdit && !isClosed && (
            <div className="flex items-center gap-2 shrink-0">
              {updateMutation.isPending && (
                <Loader2 className="size-4 animate-spin text-amber-600 dark:text-amber-400" />
              )}
              <Select
                value={project.taxBasis === "UNSPECIFIED" ? undefined : project.taxBasis}
                onValueChange={(v) => handleTaxBasisChange(v as ProjectTaxBasis)}
                disabled={updateMutation.isPending}
              >
                <SelectTrigger className="w-48 bg-background border-amber-500/40 h-9">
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

      <Card className="overflow-hidden shadow-xs">
        <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-3.5">
          <CardTitle className="text-base font-semibold">Project Context</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 p-5 text-sm sm:grid-cols-2 lg:grid-cols-1">
          <div className="flex items-start gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground"><BriefcaseBusiness className="size-4" /></div>
            <div className="min-w-0"><p className="text-xs text-muted-foreground">Type of Work</p><p className="font-medium text-foreground truncate">{PROJECT_WORK_TYPES.find((work) => work === project.description) || "Not set"}</p></div>
          </div>
          <div className="flex items-start gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
              <Building2 className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Client</p>
              <p className="font-medium text-foreground truncate">
                {project.company?.name || project.customer?.name || "—"}
              </p>
              {project.company?.name && project.customer?.name && (
                <p className="text-xs text-muted-foreground truncate">
                  {project.customer.name}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
              <User className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Owner</p>
              <p className="font-medium text-foreground truncate">
                {project.owner?.name || project.owner?.email || "Unassigned"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
              <Handshake className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Originating Deal</p>
              {project.deal?.name ? (
                <Link
                  href="/deals"
                  className="font-medium text-primary hover:underline block truncate"
                >
                  {project.deal.name}
                </Link>
              ) : (
                <p className="font-medium text-foreground">—</p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
              <Calendar className="size-4" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-muted-foreground">Timeline</p>
              <p className="text-xs text-muted-foreground">
                Start: <span className="font-medium text-foreground">{formatShortDate(project.startDate)}</span>
              </p>
              {project.deliveredAt && (
                <p className="text-xs text-muted-foreground">
                  Delivered: <span className="font-medium text-foreground">{formatShortDate(project.deliveredAt)}</span>
                </p>
              )}
              {project.completedAt && (
                <p className="text-xs text-muted-foreground">
                  Completed: <span className="font-medium text-foreground">{formatShortDate(project.completedAt)}</span>
                </p>
              )}
              {project.closedAt && (
                <p className="text-xs text-muted-foreground">
                  Closed: <span className="font-medium text-foreground">{formatShortDate(project.closedAt)}</span>
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
