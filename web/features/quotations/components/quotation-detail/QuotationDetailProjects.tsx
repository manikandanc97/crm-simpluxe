"use client";

import { Check, FileText, FolderKanban, Layers, Lock, StickyNote } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import type {
  QuotationItemType,
  QuotationProjectItem,
  QuotationScopeSection,
} from "@/shared/types/quotation";
import { Badge } from "@/shared/ui/badge";
import { scaled } from "@/shared/validations/quotation";
import { LOCKED_STAGES, parseDeliverables } from "./quotation-detail-helpers";

interface ProjectAllocation {
  id: string;
  finalPaise: bigint;
}

export function QuotationDetailProjects({
  overviewDescription,
  projects,
  isMultiProject,
  totalServicesCount,
  discount,
  tax,
  allocationById,
  legacyItems,
  activeScopeSections,
  notes,
  money,
}: {
  overviewDescription?: string;
  projects: QuotationProjectItem[];
  isMultiProject: boolean;
  totalServicesCount: number;
  discount: number;
  tax: number;
  allocationById: Map<string, ProjectAllocation>;
  legacyItems: QuotationItemType[];
  activeScopeSections: QuotationScopeSection[];
  notes?: string | null;
  money: (paise: bigint) => string;
}) {
  return (
    <div className="space-y-6 lg:col-span-2">
      {/* Quotation Overview */}
      {overviewDescription && (
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-semibold text-foreground">Overview</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
            {overviewDescription}
          </p>
        </section>
      )}

      {/* Projects & Services */}
      <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-semibold text-foreground">
              {isMultiProject ? "Projects & Services" : "Project Scope & Deliverables"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs font-medium tabular-nums">
              {projects.length} {projects.length === 1 ? "project" : "projects"}
            </Badge>
            {totalServicesCount > 0 && (
              <Badge
                variant="outline"
                className="border-border/70 bg-background text-xs font-medium text-muted-foreground tabular-nums"
              >
                {totalServicesCount} {totalServicesCount === 1 ? "service" : "services"}
              </Badge>
            )}
          </div>
        </div>

        <div className="divide-y divide-border">
          {projects.map((project, pIdx) => {
            const allocation = allocationById.get(project.id);
            const isLocked = Boolean(
              project.dealStage && LOCKED_STAGES.has(project.dealStage)
            );
            const hasAllocationDelta =
              isMultiProject && (discount > 0 || tax > 0) && allocation;

            return (
              <div key={project.id || pIdx} className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5 min-w-0 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-primary/10 px-2 text-xs font-bold text-primary tabular-nums">
                        {String(pIdx + 1).padStart(2, "0")}
                      </span>
                      <h3 className="text-base font-semibold tracking-tight text-foreground">
                        {project.name || `Project ${pIdx + 1}`}
                      </h3>
                      {project.dealStage && (
                        <Badge
                          variant="outline"
                          className="gap-1 border-border/80 bg-muted/40 text-xs font-medium text-muted-foreground"
                        >
                          {isLocked && <Lock className="h-3 w-3" aria-hidden="true" />}
                          {project.dealStage}
                        </Badge>
                      )}
                    </div>
                    {project.description?.trim() && (
                      <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                        {project.description.trim()}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 sm:text-right">
                    <p className="font-display text-lg font-bold tracking-tight text-foreground tabular-nums">
                      {money(scaled(project.amount))}
                    </p>
                    {hasAllocationDelta && (
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Final: {money(allocation.finalPaise)}
                      </p>
                    )}
                  </div>
                </div>

                {project.services.length > 0 && (
                  <div className="space-y-3.5 border-t border-border/60 pt-5">
                    <div className="flex items-center justify-between">
                      <p className="crm-type-overline text-muted-foreground">
                        Services &amp; Deliverables ({project.services.length})
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                      {project.services.map((service, sIdx) => {
                        const deliverables = parseDeliverables(service.description);
                        const legacyItem = legacyItems[sIdx];
                        const hasLegacyPricing =
                          legacyItem &&
                          (legacyItem.quantity !== undefined ||
                            legacyItem.price !== undefined ||
                            legacyItem.rate !== undefined ||
                            legacyItem.unitPrice !== undefined);
                        const isOddLastCard =
                          project.services.length % 2 === 1 &&
                          sIdx === project.services.length - 1;

                        return (
                          <div
                            key={service.id || sIdx}
                            className={cn(
                              "group rounded-xl border border-border/80 bg-muted/20 p-4 transition-colors hover:border-primary/30 hover:bg-muted/35 space-y-3",
                              isOddLastCard && "md:col-span-2"
                            )}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span className="mt-0.5 inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background px-1.5 font-mono text-xs font-semibold text-muted-foreground tabular-nums transition-colors group-hover:border-primary/30 group-hover:text-primary">
                                  {String(sIdx + 1).padStart(2, "0")}
                                </span>
                                <h4 className="text-sm font-semibold leading-snug text-foreground">
                                  {service.name || `Service ${sIdx + 1}`}
                                </h4>
                              </div>
                              {hasLegacyPricing ? (
                                <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
                                  {legacyItem.quantity ?? 1}
                                  {legacyItem.unit ? ` ${legacyItem.unit}` : ""} ×{" "}
                                  {money(
                                    scaled(
                                      Number(
                                        legacyItem.price ??
                                          legacyItem.rate ??
                                          legacyItem.unitPrice
                                      ) || 0
                                    )
                                  )}
                                </span>
                              ) : deliverables.length > 0 ? (
                                <span className="shrink-0 rounded-full bg-background/80 px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums border border-border/60">
                                  {deliverables.length}
                                </span>
                              ) : null}
                            </div>

                            {deliverables.length === 1 && (
                              <p className="text-sm text-muted-foreground leading-relaxed pl-8">
                                {deliverables[0]}
                              </p>
                            )}
                            {deliverables.length > 1 && (
                              <ul
                                className={cn(
                                  "space-y-1.5 pl-1",
                                  isOddLastCard &&
                                    "md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-1.5 md:space-y-0"
                                )}
                              >
                                {deliverables.map((line, dIdx) => (
                                  <li
                                    key={dIdx}
                                    className="flex items-start gap-2 text-sm text-muted-foreground leading-snug"
                                  >
                                    <span
                                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
                                      aria-hidden="true"
                                    >
                                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                                    </span>
                                    <span>{line}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Additional / Common Scope */}
      {activeScopeSections.length > 0 && (
        <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-muted/20 px-5 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-semibold text-foreground">
                {isMultiProject ? "Common Scope" : "Additional Scope"}
              </h2>
            </div>
            <Badge variant="secondary" className="text-xs font-medium tabular-nums">
              {activeScopeSections.length}{" "}
              {activeScopeSections.length === 1 ? "section" : "sections"}
            </Badge>
          </div>
          <div className="divide-y divide-border">
            {activeScopeSections.map((section, sIdx) => (
              <div key={section.id || sIdx} className="p-5 sm:p-6 space-y-3">
                <h3 className="text-sm font-semibold text-foreground">{section.title}</h3>
                <dl className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {section.items.map((item, iIdx) => (
                    <div
                      key={item.id || iIdx}
                      className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3.5"
                    >
                      <dt className="text-xs font-semibold text-foreground">{item.title}</dt>
                      {item.description && (
                        <dd className="mt-1 text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                          {item.description}
                        </dd>
                      )}
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Notes */}
      {notes?.trim() && (
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-semibold text-foreground">Notes</h2>
          </div>
          <div className="rounded-lg border border-border/60 bg-muted/25 px-4 py-3">
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
              {notes.trim()}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
