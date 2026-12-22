"use client";

import { PipelineLeadType } from "@/shared/types/pipeline";
import PipelineCard from "./PipelineCard";
import { Plus, Target } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";
import { cn } from "@/shared/lib/utils";
import { useCurrency } from "@/shared/hooks/use-currency";
import { PIPELINE_STAGE_LABELS } from "@/shared/utils/formatters";

interface Props {
  title: string;
  items: PipelineLeadType[];
  onSelectDeal?: (deal: PipelineLeadType) => void;
  onAddDeal?: (stage: string) => void;
}

const getStageColor = (t: string) => {
  switch (t) {
    case "PROPOSAL":
      return {
        dot: "bg-indigo-500",
        ring: "ring-indigo-500/35",
        header: "bg-indigo-500/[0.06] border-indigo-500/20",
        badge: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
      };
    case "NEGOTIATION":
      return {
        dot: "bg-amber-500",
        ring: "ring-amber-500/35",
        header: "bg-amber-500/[0.06] border-amber-500/20",
        badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
      };
    case "WON":
      return {
        dot: "bg-emerald-500",
        ring: "ring-emerald-500/35",
        header: "bg-emerald-500/[0.06] border-emerald-500/20",
        badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
      };
    case "LOST":
      return {
        dot: "bg-rose-500",
        ring: "ring-rose-500/35",
        header: "bg-rose-500/[0.06] border-rose-500/20",
        badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
      };
    default:
      return {
        dot: "bg-muted-foreground",
        ring: "ring-border",
        header: "bg-card/60 border-border/70",
        badge: "bg-muted text-muted-foreground border-border",
      };
  }
};

const PipelineColumn = ({ title, items, onSelectDeal, onAddDeal }: Props) => {
  const { setNodeRef, isOver } = useDroppable({
    id: title,
    data: { type: 'Column', title }
  });

  const totalValue = items.reduce((sum, item) => sum + (item.valueAmount || 0), 0);
  const { formatCurrency } = useCurrency();
  const formattedTotal = formatCurrency(totalValue);
  const displayTitle = PIPELINE_STAGE_LABELS[title] || title;
  const colors = getStageColor(title);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col bg-muted/40 rounded-xl min-w-[260px] lg:min-w-0 h-full border border-border transition-colors overflow-hidden shrink-0 lg:shrink",
        isOver && cn("ring-2 bg-muted/60", colors.ring)
      )}
    >
      {/* Column Header */}
      <div className={cn("shrink-0 px-3.5 py-2.5 border-b", colors.header)}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={cn("w-2 h-2 rounded-full shrink-0", colors.dot)} aria-hidden="true" />
            <h2 className="font-semibold text-foreground text-xs uppercase tracking-wider truncate">
              {displayTitle}
            </h2>
            <Badge
              variant="outline"
              className={cn("rounded-full h-5 px-1.5 min-w-[20px] justify-center text-[10px] font-semibold tabular-nums shrink-0", colors.badge)}
            >
              {items.length}
            </Badge>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onAddDeal?.(title)}
            className="size-6 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md shrink-0"
            title="Add deal to this stage"
            aria-label={`Add deal to ${displayTitle}`}
          >
            <Plus className="w-3.5 h-3.5" />
          </Button>
        </div>
        <p className="mt-1.5 text-sm font-semibold text-foreground tabular-nums leading-none">
          {formattedTotal}
        </p>
      </div>

      {/* Cards Area */}
      <div className="flex-1 min-h-0 px-2.5 py-2.5 overflow-y-auto kanban-board-scroll">
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          {items.length > 0 ? (
            <div className="flex flex-col gap-2.5 min-h-[50px]">
              {items.map((item) => (
                <PipelineCard key={item.id} item={item} onSelect={() => onSelectDeal?.(item)} />
              ))}
            </div>
          ) : (
            <div className="h-36 flex flex-col items-center justify-center text-center p-4 border border-dashed border-border rounded-lg bg-background/40">
              <Target className="w-4 h-4 text-muted-foreground/60 mb-2" />
              <p className="crm-type-caption font-medium text-muted-foreground">No deals in this stage</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onAddDeal?.(title)}
                className="mt-2 h-7 px-2.5 crm-type-caption font-medium text-muted-foreground hover:text-foreground"
              >
                <Plus className="w-3 h-3 mr-1" /> Add Deal
              </Button>
            </div>
          )}
        </SortableContext>
      </div>
    </div>
  );
};

export default PipelineColumn;
