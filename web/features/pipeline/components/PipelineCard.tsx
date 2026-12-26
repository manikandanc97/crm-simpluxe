"use client";

import { PipelineLeadType, DealStage } from "@/shared/types/pipeline";
import {
  Building2,
  Clock,
  FileText,
  MessageSquare,
  Trash2,
} from "lucide-react";
import { StatusBadge, StatusVariant } from "@/shared/components/StatusBadge";
import { CRMActionMenu } from "@/shared/components/crm";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/shared/lib/utils";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";

interface Props {
  item: PipelineLeadType;
  isOverlay?: boolean;
  onSelect?: () => void;
  onDelete?: () => void;
}

export function getPriorityVariant(priority?: string): StatusVariant {
  switch (priority?.toUpperCase()) {
    case "URGENT":
    case "HIGH":
      return "destructive";
    case "MEDIUM":
      return "warning";
    case "LOW":
      return "info";
    default:
      return "neutral";
  }
}

function getProbabilityBarClass(probability: number, stage?: string): string {
  const normalizedStage = stage?.toUpperCase();
  if (normalizedStage === DealStage.WON || probability >= 100) return "bg-success";
  if (normalizedStage === DealStage.LOST || probability <= 0) return "bg-destructive/70";
  if (probability >= 70) return "bg-success";
  if (probability >= 40) return "bg-warning";
  return "bg-info";
}

const PipelineCard = ({ item, isOverlay, onSelect, onDelete }: Props) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, data: { type: "Card", item } });

  const { hasPermission } = useAuth();

  const numericValue = item.valueAmount
    ? item.valueAmount
    : Number(String(item.value || "0").replace(/[^0-9.-]+/g, ""));

  const probability = Math.max(0, Math.min(100, Number(item.probability ?? 0)));
  const probabilityBarClass = getProbabilityBarClass(probability, item.stage);

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  if (isDragging && !isOverlay) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="h-32 w-full rounded-xl border border-dashed border-primary/35 bg-primary/5"
      />
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-3.5 text-card-foreground shadow-[var(--shadow-card)] transition-all duration-200 motion-reduce:transition-none cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        isDragging && "opacity-40 ring-2 ring-primary/50 ring-offset-2",
        isOverlay && "opacity-100 scale-[1.02] rotate-1 border-primary/40 ring-2 ring-primary/30 shadow-xl cursor-grabbing",
        !isDragging &&
          !isOverlay &&
          "hover:-translate-y-0.5 hover:border-border hover:shadow-[var(--shadow-card-hover)] motion-reduce:hover:translate-y-0"
      )}
      {...attributes}
      {...listeners}
      role="article"
      aria-label={`Deal: ${item.name}`}
    >
      {/* Header: Priority, Stuck Alert & Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <StatusBadge
            status={item.priority || "Low"}
            variant={getPriorityVariant(item.priority)}
            showDot
            className="h-5 rounded-full px-2 text-[11px] font-medium shrink-0"
          />
          {item.isStuck && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="inline-flex h-5 items-center gap-1 rounded-full border border-destructive/25 bg-destructive/10 px-1.5 text-[10px] font-semibold text-destructive shrink-0"
                    aria-label="Overdue deal: no activity for 10 days"
                  >
                    <Clock className="size-2.5" />
                    <span>Stuck</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-[11px] font-medium">No activity for 10+ days</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        <CRMActionMenu
          triggerOrientation="horizontal"
          triggerClassName="size-6 p-0 -mr-1 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-muted hover:text-foreground"
          items={[
            {
              label: "Edit / Quick Note",
              icon: MessageSquare,
              onClick: () => onSelect?.(),
            },
            {
              label: "Create quotation",
              icon: FileText,
              href: `/quotations/new?dealId=${encodeURIComponent(item.id)}`,
              hidden: !hasPermission(PERMISSIONS.QUOTATIONS_CREATE),
            },
            {
              label: "Delete deal",
              icon: Trash2,
              variant: "destructive",
              separatorBefore: true,
              onClick: () => onDelete?.(),
              hidden: !onDelete || !hasPermission(PERMISSIONS.DEALS_DELETE),
            },
          ]}
        />
      </div>

      {/* Title & Company */}
      <div className="flex flex-col gap-1 min-w-0">
        <h3
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.();
          }}
          className="cursor-pointer truncate text-sm font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary"
          title={item.name}
        >
          {item.name}
        </h3>
        {item.company && item.company !== item.name && (
          <div className="flex items-center gap-1.5 min-w-0 text-muted-foreground">
            <Building2 className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true" />
            <p className="truncate text-xs" title={item.company}>
              {item.company}
            </p>
          </div>
        )}
      </div>

      {/* Footer: Value & Probability Progress */}
      <div className="flex items-center justify-between gap-3 border-t border-border/50 pt-2.5">
        <CurrencyValue
          value={numericValue}
          className="text-base font-bold tracking-tight text-foreground tabular-nums"
        />
        <div
          className="flex items-center gap-2 shrink-0"
          aria-label={`Win probability ${probability}%`}
        >
          <div className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300 motion-reduce:transition-none",
                probabilityBarClass
              )}
              style={{ width: `${probability}%` }}
            />
          </div>
          <span className="min-w-[2.25rem] text-right text-xs font-medium text-muted-foreground tabular-nums">
            {probability}%
          </span>
        </div>
      </div>
    </div>
  );
};

export default PipelineCard;
