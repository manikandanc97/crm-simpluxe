"use client";

import React, { useState } from "react";
import { Check, ChevronDown, ChevronUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormModal } from "@/shared/components/crm/FormModal";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { cn } from "@/shared/lib/utils";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  DEFAULT_STAGES,
  normalizeStageColor,
  normalizeStages,
  resolveStageColorClasses,
  type Stage,
} from "../constants/deal-settings.constants";
import { dispatchPipelineSettingsUpdated } from "../hooks/use-pipeline-settings";
import { StageColorSwatches } from "./StageColorSwatches";

export interface CustomizePipelineModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function readStoredSettings(storageKey: string, legacyKey: string) {
  if (typeof window === "undefined") return { raw: null as Record<string, unknown> | null, stages: DEFAULT_STAGES };
  try {
    const raw = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyKey);
    if (!raw) return { raw: null, stages: DEFAULT_STAGES };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const stages = Array.isArray(parsed.stages) && parsed.stages.length > 0
      ? normalizeStages(parsed.stages as Stage[])
      : DEFAULT_STAGES;
    return { raw: parsed, stages };
  } catch {
    return { raw: null, stages: DEFAULT_STAGES };
  }
}

export function CustomizePipelineModal({
  open,
  onOpenChange,
}: CustomizePipelineModalProps) {
  const { user } = useAuth();
  const tenantId =
    user?.tenantId ||
    (user as { activeTenantId?: string } | null)?.activeTenantId ||
    "default";
  const storageKey = `simpluxe_deal_settings_${tenantId}`;
  const legacyStorageKey = `Simpluxe CRM_deal_settings_${tenantId}`;

  const [stages, setStages] = useState<Stage[]>(DEFAULT_STAGES);
  const [newStageName, setNewStageName] = useState("");
  const [newStageColor, setNewStageColor] = useState("info");
  const [openColorId, setOpenColorId] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  // Sync latest stages when opening modal without cascading effect renders
  if (open && !prevOpen) {
    setPrevOpen(true);
    setStages(readStoredSettings(storageKey, legacyStorageKey).stages);
    setOpenColorId(null);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const persistStages = (nextStages: Stage[]) => {
    setStages(nextStages);
    if (typeof window === "undefined") return;
    try {
      const { raw } = readStoredSettings(storageKey, legacyStorageKey);
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          ...(raw ?? {}),
          stages: nextStages,
          updatedAt: new Date().toISOString(),
        })
      );
      dispatchPipelineSettingsUpdated(tenantId, nextStages);
    } catch {
      toast.error("Failed to save pipeline changes");
    }
  };

  const handleMoveStage = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= stages.length) return;
    const updated = [...stages];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    persistStages(updated);
  };

  const handleUpdateColor = (id: string, color: string) => {
    persistStages(
      stages.map((s) => (s.id === id ? { ...s, color } : s))
    );
  };

  const handleUpdateName = (id: string, name: string) => {
    persistStages(
      stages.map((s) => (s.id === id ? { ...s, name } : s))
    );
  };

  const handleAddStage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStageName.trim();
    if (!trimmed) return;

    const newStage: Stage = {
      id: `stage_${Date.now()}`,
      name: trimmed,
      probability: 50,
      slaDays: 5,
      color: normalizeStageColor(newStageColor),
      type: "OPEN",
    };

    const terminalIndex = stages.findIndex(
      (s) => s.type === "WON" || s.type === "LOST"
    );
    const updated =
      terminalIndex !== -1
        ? [...stages.slice(0, terminalIndex), newStage, ...stages.slice(terminalIndex)]
        : [...stages, newStage];

    persistStages(updated);
    setNewStageName("");
    toast.success(`"${trimmed}" added to pipeline`);
  };

  const handleDeleteStage = (id: string) => {
    const stage = stages.find((s) => s.id === id);
    if (!stage) return;
    if (stage.isSystem || stage.type === "WON" || stage.type === "LOST") {
      return;
    }
    if (stages.filter((s) => s.type === "OPEN").length <= 1) {
      toast.error("Pipeline needs at least one open stage");
      return;
    }
    persistStages(stages.filter((s) => s.id !== id));
    if (openColorId === id) setOpenColorId(null);
    toast.success(`"${stage.name}" removed`);
  };

  const handleReset = () => {
    persistStages(DEFAULT_STAGES);
    setOpenColorId(null);
    toast.success("Pipeline reset to default order and colors");
  };

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Customize Pipeline"
      description="Add new stages, change order, and pick standard colors."
      contentClassName="space-y-4 pt-4"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="text-xs text-muted-foreground hover:text-foreground gap-1.5"
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="gap-1.5 text-xs font-semibold px-5"
          >
            <Check className="size-3.5" />
            Done
          </Button>
        </div>
      }
    >
      {/* Existing Pipeline Stages */}
      <div className="space-y-2">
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
              className="rounded-xl border border-border bg-card transition-colors hover:border-border"
            >
              <div className="flex items-center gap-2.5 px-3 py-2.5">
                <span className="crm-type-caption w-4 shrink-0 text-center font-semibold tabular-nums text-muted-foreground">
                  {idx + 1}
                </span>

                {/* Color Dot Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setOpenColorId(isColorOpen ? null : stage.id)
                  }
                  aria-expanded={isColorOpen}
                  aria-label={`Change color for ${stage.name}`}
                  title="Click to change color"
                  className={cn(
                    "size-5 shrink-0 rounded-full border border-border/60 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                    colorClasses.swatch,
                    isColorOpen && "ring-2 ring-ring/60 ring-offset-1 ring-offset-background"
                  )}
                />

                {/* Stage Name */}
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Input
                    value={stage.name}
                    onChange={(e) => handleUpdateName(stage.id, e.target.value)}
                    aria-label={`Stage name ${idx + 1}`}
                    className="h-8 flex-1 min-w-0 border-transparent bg-transparent px-2 text-xs font-semibold hover:border-border focus-visible:border-ring focus-visible:bg-background"
                  />
                  {isTerminalWon && (
                    <Badge
                      variant="success"
                      className="crm-type-overline normal-case tracking-normal shrink-0 px-1.5 py-0 font-semibold"
                    >
                      Won
                    </Badge>
                  )}
                  {isTerminalLost && (
                    <Badge
                      variant="destructive"
                      className="crm-type-overline normal-case tracking-normal shrink-0 px-1.5 py-0 font-semibold"
                    >
                      Lost
                    </Badge>
                  )}
                </div>

                {/* Order & Delete */}
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={idx === 0}
                    onClick={() => handleMoveStage(idx, "up")}
                    aria-label={`Move ${stage.name} up`}
                    title="Move up"
                    className="size-7 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  >
                    <ChevronUp className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={idx === stages.length - 1}
                    onClick={() => handleMoveStage(idx, "down")}
                    aria-label={`Move ${stage.name} down`}
                    title="Move down"
                    className="size-7 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  >
                    <ChevronDown className="size-3.5" />
                  </Button>
                  {!isTerminal && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => handleDeleteStage(stage.id)}
                      aria-label={`Delete ${stage.name}`}
                      title="Delete stage"
                      className="size-7 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Inline Standard Color Swatches (never jumps outside modal) */}
              {isColorOpen && (
                <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-muted/25 px-3 py-2.5 rounded-b-xl">
                  <span className="crm-type-caption font-medium text-muted-foreground shrink-0">
                    Color
                  </span>
                  <StageColorSwatches
                    value={colorKey}
                    onChange={(color) => {
                      handleUpdateColor(stage.id, color);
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

      {/* Add New Stage */}
      <form
        onSubmit={handleAddStage}
        className="space-y-3 rounded-xl border border-dashed border-border bg-muted/20 p-3.5"
      >
        <div className="flex items-center gap-2">
          <Input
            placeholder="New pipeline name (e.g. Discovery)"
            value={newStageName}
            onChange={(e) => setNewStageName(e.target.value)}
            className="h-9 flex-1 bg-background text-xs"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!newStageName.trim()}
            className="h-9 shrink-0 gap-1.5 text-xs font-semibold"
          >
            <Plus className="size-3.5" />
            Add
          </Button>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="crm-type-caption font-medium text-muted-foreground shrink-0">
            Color
          </span>
          <StageColorSwatches
            value={newStageColor}
            onChange={setNewStageColor}
            ariaLabel="Color for new pipeline stage"
          />
        </div>
      </form>
    </FormModal>
  );
}
