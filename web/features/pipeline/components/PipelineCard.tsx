"use client";

import { PipelineLeadType } from "@/shared/types/pipeline";
import { 
  Clock,
  FileText,
  MessageSquare 
} from "lucide-react";
import { StatusBadge, StatusVariant } from "@/shared/components/StatusBadge";
import { CRMActionMenu } from "@/shared/components/crm";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/shared/lib/utils";
import { useCurrency } from "@/shared/hooks/use-currency";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";

interface Props {
  item: PipelineLeadType;
  isOverlay?: boolean;
  onSelect?: () => void;
}

export function getPriorityVariant(priority?: string): StatusVariant {
  switch (priority?.toUpperCase()) {
    case "URGENT":
      return "purple";
    case "HIGH":
      return "rose";
    case "MEDIUM":
      return "amber";
    case "LOW":
      return "blue";
    default:
      return "neutral";
  }
}

const PipelineCard = ({ item, isOverlay, onSelect }: Props) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: item.id, data: { type: 'Card', item } });
  
  const { formatCurrency } = useCurrency();
  const { hasPermission } = useAuth();

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  if (isDragging && !isOverlay) {
    return (
      <div 
        ref={setNodeRef}
        style={style}
        className="bg-muted/50 rounded-lg border border-dashed border-border h-[96px] w-full"
      />
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative flex flex-col gap-1.5 rounded-lg border border-border bg-card p-2.5 text-card-foreground shadow-xs transition-colors cursor-pointer",
        isDragging && "opacity-50 ring-2 ring-primary ring-offset-2",
        isOverlay && "opacity-100 ring-2 ring-primary shadow-md cursor-grabbing",
        !isDragging && !isOverlay && "hover:border-primary/40 hover:bg-card"
      )}
      {...attributes}
      {...listeners}
    >
      {/* Header: Priority, Stuck Alert & Options */}
      <div className="flex justify-between items-center gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <StatusBadge
            status={item.priority || "Low"}
            variant={getPriorityVariant(item.priority)}
            className="text-[10px] px-1.5 py-0 h-4 shrink-0"
          />
          {item.isStuck && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="w-4 h-4 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center shrink-0"
                    aria-label="Overdue deal: no activity for 10 days"
                  >
                    <Clock className="w-2.5 h-2.5" />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-[10px] font-semibold">STUCK: No activity for 10 days</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
        
        <CRMActionMenu
          triggerOrientation="horizontal"
          triggerClassName="h-6 w-6 p-0 -mr-1"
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
          ]}
        />
      </div>

      {/* Title & Company */}
      <div className="flex flex-col gap-0.5">
        <h3
          onClick={(e) => { e.stopPropagation(); onSelect?.(); }}
          className="font-semibold text-foreground group-hover:text-primary transition-colors text-sm truncate cursor-pointer"
        >
          {item.name}
        </h3>
        {item.company && item.company !== item.name && (
          <p className="text-xs text-muted-foreground truncate">{item.company}</p>
        )}
      </div>

      {/* Metrics */}
      <div className="flex items-center justify-between pt-1.5 border-t border-border/60">
        <span className="text-sm font-semibold text-foreground tabular-nums">
          {item.valueAmount
            ? formatCurrency(item.valueAmount)
            : formatCurrency(Number(String(item.value || "0").replace(/[^0-9.-]+/g, "")))}
        </span>
        <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
          {item.probability}%
        </span>
      </div>
    </div>
  );
};

export default PipelineCard;
