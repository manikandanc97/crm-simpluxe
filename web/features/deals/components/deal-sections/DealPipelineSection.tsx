"use client";

import React, { useState } from "react";
import { SettingsSection } from "@/shared/components/crm/ContextualSettingsComponents";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/shared/ui/tooltip";
import {
  Kanban,
  Clock,
  Plus,
  Trash2,
  GripVertical,
  ChevronUp,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import {
  normalizeStageColor,
  resolveStageColorClasses,
  type Stage,
} from "../../constants/deal-settings.constants";
import { StageColorSwatches } from "../StageColorSwatches";
import { cn } from "@/shared/lib/utils";

export interface DealPipelineSectionProps {
  stages: Stage[];
  newStageName: string;
  setNewStageName: (v: string) => void;
  newStageProb: string;
  setNewStageProb: (v: string) => void;
  newStageSla: string;
  setNewStageSla: (v: string) => void;
  newStageColor: string;
  setNewStageColor: (v: string) => void;
  totalOpenSlaDays: number;
  onUpdateName: (id: string, name: string) => void;
  onUpdateColor: (id: string, color: string) => void;
  onUpdateProbability: (id: string, prob: number) => void;
  onUpdateSla: (id: string, days: number) => void;
  onMoveStage: (index: number, direction: "up" | "down") => void;
  onAddStage: (e: React.FormEvent) => void;
  onDeleteStage: (id: string) => void;
  onResetStages: () => void;
}

export function DealPipelineSection({
  stages,
  newStageName,
  setNewStageName,
  newStageProb,
  setNewStageProb,
  newStageSla,
  setNewStageSla,
  newStageColor,
  setNewStageColor,
  totalOpenSlaDays,
  onUpdateName,
  onUpdateColor,
  onUpdateProbability,
  onUpdateSla,
  onMoveStage,
  onAddStage,
  onDeleteStage,
  onResetStages,
}: DealPipelineSectionProps) {
  const [openColorId, setOpenColorId] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <SettingsSection
        title="Deal Pipeline & Progression Stages"
        description="Add new pipeline stages, reorder columns, choose standard colors, and tune probability weighting and SLA targets."
        icon={Kanban}
        headerAction={
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="crm-type-overline normal-case tracking-normal font-semibold bg-primary/5 text-primary border-primary/20"
            >
              Default Sales Pipeline
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetStages}
              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
              title="Reset stages to default order and colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">Reset</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-2 overflow-x-auto">
          <div className="min-w-[540px] space-y-2">
            <div className="grid grid-cols-12 px-3 py-2 crm-type-caption font-semibold text-muted-foreground uppercase tracking-wider bg-muted/40 border border-border/60 rounded-lg items-center gap-2">
              <span className="col-span-6">Order, Color &amp; Stage Name</span>
              <span className="col-span-2 text-center">Prob (%)</span>
              <span className="col-span-2 text-center">SLA (Days)</span>
              <span className="col-span-2 text-right pr-1">Actions</span>
            </div>

            <div className="space-y-1.5">
              {stages.map((stage, idx) => {
                const isTerminalWon =
                  stage.type === "WON" || stage.id.toUpperCase() === "WON";
                const isTerminalLost =
                  stage.type === "LOST" || stage.id.toUpperCase() === "LOST";
                const isTerminal = isTerminalWon || isTerminalLost;
                const colorKey = normalizeStageColor(stage.color, stage.id);
                const colorClasses = resolveStageColorClasses(colorKey, stage.id);
                const isColorOpen = openColorId === stage.id;

                return (
                  <div
                    key={stage.id}
                    className="border border-border/70 rounded-lg bg-card hover:border-border transition-colors text-xs"
                  >
                    <div className="grid grid-cols-12 items-center px-3 py-2 gap-2">
                      {/* Order, Color & Name */}
                      <div className="col-span-6 flex items-center gap-2 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />
                        <span
                          className="crm-type-caption font-semibold tabular-nums text-muted-foreground w-4 shrink-0 text-center"
                          aria-label={`Position ${idx + 1}`}
                        >
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenColorId(isColorOpen ? null : stage.id)
                          }
                          aria-expanded={isColorOpen}
                          aria-label={`Change color for ${stage.name}`}
                          title="Click to change color"
                          className={cn(
                            "size-4.5 rounded-full shrink-0 border border-border/60 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                            colorClasses.swatch,
                            isColorOpen && "ring-2 ring-ring/60 ring-offset-1 ring-offset-background"
                          )}
                        />
                        <div className="min-w-0 flex-1 flex items-center gap-1.5">
                          <Input
                            value={stage.name}
                            onChange={(e) => onUpdateName(stage.id, e.target.value)}
                            aria-label={`Stage name for position ${idx + 1}`}
                            className="h-7.5 text-xs font-semibold px-2 min-w-0 bg-transparent border-transparent hover:border-border focus-visible:border-ring focus-visible:bg-background"
                          />
                          {isTerminalWon ? (
                            <Badge
                              variant="success"
                              className="crm-type-overline normal-case tracking-normal py-0 px-1 font-semibold shrink-0"
                            >
                              Won
                            </Badge>
                          ) : isTerminalLost ? (
                            <Badge
                              variant="destructive"
                              className="crm-type-overline normal-case tracking-normal py-0 px-1 font-semibold shrink-0"
                            >
                              Lost
                            </Badge>
                          ) : null}
                        </div>
                      </div>

                      {/* Probability */}
                      <div className="col-span-2 flex justify-center">
                        <div className="relative flex items-center">
                          <Input
                            type="number"
                            min="0"
                            max="100"
                            value={stage.probability}
                            disabled={isTerminalWon || isTerminalLost}
                            onChange={(e) =>
                              onUpdateProbability(
                                stage.id,
                                parseInt(e.target.value, 10) || 0
                              )
                            }
                            aria-label={`Win probability for ${stage.name}`}
                            className="w-16 h-7.5 text-center text-xs font-semibold pr-4 tabular-nums"
                          />
                          <span className="absolute right-1.5 crm-type-overline normal-case tracking-normal font-normal text-muted-foreground pointer-events-none">
                            %
                          </span>
                        </div>
                      </div>

                      {/* SLA */}
                      <div className="col-span-2 flex justify-center">
                        {isTerminal ? (
                          <span className="crm-type-caption text-muted-foreground/60 italic">
                            —
                          </span>
                        ) : (
                          <div className="relative flex items-center">
                            <Input
                              type="number"
                              min="0"
                              max="90"
                              value={stage.slaDays}
                              onChange={(e) =>
                                onUpdateSla(
                                  stage.id,
                                  parseInt(e.target.value, 10) || 0
                                )
                              }
                              aria-label={`SLA days for ${stage.name}`}
                              className="w-16 h-7.5 text-center text-xs pr-4 tabular-nums"
                            />
                            <span className="absolute right-1.5 crm-type-overline normal-case tracking-normal font-normal text-muted-foreground pointer-events-none">
                              d
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Reorder & Delete */}
                      <div className="col-span-2 flex items-center justify-end gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === 0}
                          onClick={() => onMoveStage(idx, "up")}
                          className="h-6 w-6 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          title="Move up"
                          aria-label={`Move ${stage.name} up`}
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === stages.length - 1}
                          onClick={() => onMoveStage(idx, "down")}
                          className="h-6 w-6 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          title="Move down"
                          aria-label={`Move ${stage.name} down`}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </Button>
                        {isTerminal ? (
                          <TooltipProvider delayDuration={200}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="inline-block">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    disabled
                                    className="h-6 w-6 text-muted-foreground/30 cursor-not-allowed"
                                    aria-label="System stage cannot be removed"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </span>
                              </TooltipTrigger>
                              <TooltipContent className="crm-type-caption max-w-xs">
                                System terminal stages cannot be removed
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onDeleteStage(stage.id)}
                            className="h-6 w-6 text-muted-foreground hover:text-destructive"
                            title="Delete stage"
                            aria-label={`Delete ${stage.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {isColorOpen && (
                      <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-muted/25 px-3 py-2 rounded-b-lg">
                        <span className="crm-type-caption font-medium text-muted-foreground shrink-0">
                          Standard Color
                        </span>
                        <StageColorSwatches
                          value={colorKey}
                          onChange={(color) => {
                            onUpdateColor(stage.id, color);
                            setOpenColorId(null);
                          }}
                          ariaLabel={`Standard colors for ${stage.name}`}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Add New Pipeline Stage Form */}
        <form
          onSubmit={onAddStage}
          className="mt-3 p-3.5 rounded-xl border border-dashed border-border/80 bg-muted/15 space-y-3"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <Input
              placeholder="New pipeline stage name (e.g. Discovery)"
              value={newStageName}
              onChange={(e) => setNewStageName(e.target.value)}
              className="text-xs h-8.5 flex-1 bg-background"
            />
            <div className="flex items-center gap-2">
              <div className="relative flex items-center">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="Win %"
                  value={newStageProb}
                  onChange={(e) => setNewStageProb(e.target.value)}
                  aria-label="New stage probability"
                  className="w-18 text-xs h-8.5 text-center pr-4 bg-background tabular-nums"
                />
                <span className="absolute right-2 crm-type-overline normal-case tracking-normal font-normal text-muted-foreground pointer-events-none">
                  %
                </span>
              </div>
              <div className="relative flex items-center">
                <Input
                  type="number"
                  min="0"
                  max="90"
                  placeholder="SLA"
                  value={newStageSla}
                  onChange={(e) => setNewStageSla(e.target.value)}
                  aria-label="New stage SLA days"
                  className="w-16 text-xs h-8.5 text-center pr-4 bg-background tabular-nums"
                />
                <span className="absolute right-1.5 crm-type-overline normal-case tracking-normal font-normal text-muted-foreground pointer-events-none">
                  d
                </span>
              </div>
              <Button
                type="submit"
                size="sm"
                variant="default"
                disabled={!newStageName.trim()}
                className="text-xs font-semibold gap-1.5 h-8.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Add Stage
              </Button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="crm-type-caption font-medium text-muted-foreground shrink-0">
              Color
            </span>
            <StageColorSwatches
              value={newStageColor}
              onChange={setNewStageColor}
              ariaLabel="Color for new stage"
            />
          </div>
        </form>

        {/* Pipeline SLA Summary */}
        <div className="mt-3 p-3 rounded-xl border border-border/50 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary shrink-0" />
            <span>
              Estimated Total Pipeline Cycle SLA:{" "}
              <strong className="text-foreground tabular-nums">
                {totalOpenSlaDays} days
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-3 crm-type-caption">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-info inline-block" aria-hidden="true" />
              {stages.filter((s) => s.type === "OPEN").length} Open Stages
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-success inline-block" aria-hidden="true" />
              {stages.filter((s) => s.type !== "OPEN").length} Terminal Stages
            </span>
          </div>
        </div>
      </SettingsSection>
    </div>
  );
}
