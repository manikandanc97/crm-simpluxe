"use client";

import { FolderKanban, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import type { FieldArrayWithId, FieldErrors } from "react-hook-form";
import { FormInput, FormTextarea } from "@/shared/components/form-fields";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { LOCKED_STAGES, type QuoteValues } from "./quote-form-helpers";

const ProjectEditorBlock = dynamic(
  () =>
    import("./ProjectEditorBlock").then((mod) => ({
      default: mod.ProjectEditorBlock,
    })),
  {
    loading: () => (
      <div
        className="space-y-4 rounded-lg border border-border bg-muted/15 p-4"
        aria-busy="true"
      >
        <span role="status" className="sr-only">
          Loading project editor
        </span>
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
        <Skeleton className="h-20 w-full" />
      </div>
    ),
  }
);

interface QuoteProjectsSectionProps {
  hidden: boolean;
  active: boolean;
  isMultiProject: boolean;
  projectCountLabel: string;
  projectFields: FieldArrayWithId<QuoteValues, "projects", "id">[];
  watchedProjects: QuoteValues["projects"];
  projectsError?: FieldErrors<QuoteValues>["projects"];
  onRequestRemoveProject: (index: number) => void;
  onAddProject: () => void;
}

export function QuoteProjectsSection({
  hidden,
  active,
  isMultiProject,
  projectCountLabel,
  projectFields,
  watchedProjects,
  projectsError,
  onRequestRemoveProject,
  onAddProject,
}: QuoteProjectsSectionProps) {
  const errorMessage = projectsError?.message || projectsError?.root?.message;

  return (
    <section
      hidden={hidden}
      className="rounded-xl border border-border bg-card shadow-xs"
      aria-labelledby="projects-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
            <FolderKanban className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="projects-heading"
                tabIndex={-1}
                className="scroll-mt-8 text-sm font-semibold text-foreground sm:text-base"
              >
                {isMultiProject ? "Projects & services" : "Project & services"}
              </h2>
              {isMultiProject && (
                <Badge
                  variant="secondary"
                  className="h-5 px-2 text-[10px] font-semibold tabular-nums"
                >
                  {projectCountLabel}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              Enter pricing at the project level and list deliverables cleanly.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        {isMultiProject && (
          <div className="space-y-4">
            <FormInput
              name="projectTitle"
              label="Quotation title"
              placeholder="Enter quotation title"
              required
            />
            <FormTextarea
              name="projectDescription"
              label="Quotation description (optional)"
              placeholder="Brief overview covering the included projects"
            />
          </div>
        )}
        {active &&
          projectFields.map((projectField, projectIndex) => {
            const stage = watchedProjects[projectIndex]?.dealStage;
            const isLocked = Boolean(stage && LOCKED_STAGES.has(stage));
            return (
              <ProjectEditorBlock
                key={projectField.id}
                index={projectIndex}
                isMultiProject={isMultiProject}
                isLocked={isLocked}
                dealStage={stage ?? undefined}
                canRemove={projectFields.length > 1 && !isLocked}
                onRemove={() => onRequestRemoveProject(projectIndex)}
              />
            );
          })}
        {errorMessage && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full border-dashed border-border bg-muted/15 text-foreground hover:border-foreground/30 hover:bg-muted/40"
          disabled={projectFields.length >= 25}
          onClick={onAddProject}
        >
          <Plus className="size-3.5" />
          Add project
        </Button>
      </div>
    </section>
  );
}
