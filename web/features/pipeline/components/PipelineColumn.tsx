"use client";

import { EmptyState } from "@/shared/components/EmptyState";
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
import { resolveStageColorClasses } from "@/features/deals/constants/deal-settings.constants";

interface Props {
  title: string;
  displayName?: string;
  color?: string;
  items: PipelineLeadType[];
  compactGrid?: boolean;
  onSelectDeal?: (deal: PipelineLeadType) => void;
  onAddDeal?: (stage: string) => void;
}

const PipelineColumn = ({
  title,
  displayName,
  color,
  items,
  compactGrid = true,
  onSelectDeal,
  onAddDeal,
}: Props) => {
  const { setNodeRef, isOver } = useDroppable({
    id: title,
    data: { type: "Column", title },
  });

  const totalValue = items.reduce((sum, item) => sum + (item.valueAmount || 0), 0);
  const { formatCurrency } = useCurrency();
  const formattedTotal = formatCurrency(totalValue);
  const displayTitle = displayName?.trim() || PIPELINE_STAGE_LABELS[title] || title;
  const colors = resolveStageColorClasses(color, title);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col rounded-xl h-full border border-border transition-colors overflow-hidden",
        compactGrid
          ? "min-w-[260px] lg:min-w-0 shrink-0 lg:shrink"
          : "w-[290px] min-w-[290px] shrink-0",
        colors.surface,
        isOver && cn("ring-2", colors.ring)
      )}
    >
      {/* Column Header */}
      <div className={cn("shrink-0 px-3.5 py-2.5 border-b", colors.header)}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn("w-2 h-2 rounded-full shrink-0", colors.dot)}
              aria-hidden="true"
            />
            <h2 className="font-semibold text-foreground text-xs uppercase tracking-wider truncate">
              {displayTitle}
            </h2>
            <Badge
              variant="outline"
              className={cn(
                "rounded-full h-5 px-1.5 min-w-[20px] justify-center text-[10px] font-semibold tabular-nums shrink-0",
                colors.badge
              )}
            >
              {items.length}
            </Badge>
          </div>
          {onAddDeal && (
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
          )}
        </div>
        <p className="mt-1.5 text-sm font-semibold text-foreground tabular-nums leading-none">
          {formattedTotal}
        </p>
      </div>

      {/* Cards Area */}
      <div className="flex-1 min-h-0 px-2.5 py-2.5 overflow-y-auto kanban-board-scroll">
        <SortableContext
          items={items.map((i) => i.id)}
          strategy={verticalListSortingStrategy}
        >
          {items.length > 0 ? (
            <div className="flex flex-col gap-2.5 min-h-[50px]">
              {items.map((item) => (
                <PipelineCard
                  key={item.id}
                  item={item}
                  onSelect={() => onSelectDeal?.(item)}
                />
              ))}
            </div>
          ) : (
            <EmptyState size="sm" icon={Target} title="No deals in this stage" />
          )}
        </SortableContext>
      </div>
    </div>
  );
};

export default PipelineColumn;
