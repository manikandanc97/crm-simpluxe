"use client";

import { useState, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import { 
  DndContext, 
  DragOverlay, 
  closestCorners, 
  KeyboardSensor, 
  PointerSensor, 
  useSensor, 
  useSensors, 
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  defaultDropAnimationSideEffects
} from "@dnd-kit/core";
import { 
  arrayMove, 
  sortableKeyboardCoordinates, 
} from "@dnd-kit/sortable";
import PipelineColumn from "./PipelineColumn";
import PipelineCard from "./PipelineCard";
import { PipelineToolbar } from "./PipelineToolbar";
import { PipelineLeadType, DealStage } from "@/shared/types/pipeline";
import { toast } from "sonner";
import { useCRMStore } from "@/shared/store/useCRMStore";
import { useDeleteDeal, useUpdatePipelineItem } from "@/shared/hooks/use-crm";
import { CRMDeleteDialog } from "@/shared/components/crm";
import { WonLostModal, WonLostSubmitData } from "./WonLostModal";
import { ConfirmMoveModal, type ConfirmMoveSubmitData } from "./ConfirmMoveModal";
import { useCurrency } from "@/shared/hooks/use-currency";
import {
  DEFAULT_STAGES,
  getStageKey,
  isSystemDealStage,
  type Stage,
} from "@/features/deals/constants/deal-settings.constants";
import { cn } from "@/shared/lib/utils";

const DealDrawer = dynamic(
  () => import("./DealDrawer").then((m) => ({ default: m.DealDrawer })),
  { ssr: false }
);

interface PipelineBoardProps {
  items: PipelineLeadType[];
  pipelineStages?: Stage[];
  onAddDeal?: (stage: string) => void;
}

const PipelineBoard = ({ items, pipelineStages = DEFAULT_STAGES, onAddDeal }: PipelineBoardProps) => {
  const activeStages = useMemo(
    () => (pipelineStages.length > 0 ? pipelineStages : DEFAULT_STAGES),
    [pipelineStages]
  );
  const stageKeys = useMemo(
    () => activeStages.map((s) => getStageKey(s)),
    [activeStages]
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [sortValue, setSortValue] = useState("created_desc");
  const [filterValue, setFilterValue] = useState("all");

  const [activeItem, setActiveItem] = useState<PipelineLeadType | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<PipelineLeadType | null>(null);
  const [dealToDelete, setDealToDelete] = useState<PipelineLeadType | null>(null);
  const [hasOpenedDealDrawer, setHasOpenedDealDrawer] = useState(false);

  if (selectedDeal && !hasOpenedDealDrawer) {
    setHasOpenedDealDrawer(true);
  }
  const [wonLostModal, setWonLostModal] = useState<{ isOpen: boolean; type: DealStage.WON | DealStage.LOST | null; deal: PipelineLeadType | null; originalStage: PipelineLeadType["stage"] | null }>({
    isOpen: false,
    type: null,
    deal: null,
    originalStage: null,
  });
  const [confirmMoveModal, setConfirmMoveModal] = useState<{ isOpen: boolean; deal: PipelineLeadType | null; targetStage: string | null; originalStage: string | null }>({
    isOpen: false,
    deal: null,
    targetStage: null,
    originalStage: null,
  });
  const originalStageRef = useRef<PipelineLeadType["stage"] | null>(null);
  
  const { movePipelineItem, setPipelineItems } = useCRMStore();
  const { mutate: updatePipelineItem, isPending: isUpdating } = useUpdatePipelineItem();
  const { mutate: deleteDeal, isPending: isDeleting } = useDeleteDeal();
  const { formatCurrency } = useCurrency();

  const filteredItems = useMemo(() => {
    let result = [...items];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (item) =>
          item.name?.toLowerCase().includes(q) ||
          item.company?.toLowerCase().includes(q)
      );
    }

    if (filterValue === "hot") {
      result = result.filter(
        (item) =>
          item.priority?.toUpperCase() === "HIGH" ||
          item.priority?.toUpperCase() === "URGENT" ||
          (item.probability || 0) >= 70
      );
    } else if (filterValue === "stuck") {
      result = result.filter((item) => item.isStuck);
    }

    if (sortValue === "value_desc") {
      result.sort((a, b) => (b.valueAmount || 0) - (a.valueAmount || 0));
    } else if (sortValue === "prob_desc") {
      result.sort((a, b) => (b.probability || 0) - (a.probability || 0));
    } else if (sortValue === "created_desc") {
      result.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
      );
    }

    return result;
  }, [items, searchQuery, filterValue, sortValue]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const item = items.find((i) => i.id === active.id);
    if (item) {
      setActiveItem(item);
      originalStageRef.current = item.stage;
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    if (activeId === overId) return;

    const isActiveACard = active.data.current?.type === "Card";
    const isOverACard = over.data.current?.type === "Card";
    const isOverAColumn = over.data.current?.type === "Column";

    if (!isActiveACard) return;

    if (isOverACard) {
      const activeIndex = items.findIndex((i) => i.id === activeId);
      const overIndex = items.findIndex((i) => i.id === overId);

      if (items[activeIndex].stage !== items[overIndex].stage) {
        movePipelineItem(activeId as string, items[overIndex].stage);
      } else {
        const newItems = arrayMove(items, activeIndex, overIndex);
        setPipelineItems(newItems);
      }
    }

    if (isOverAColumn && stageKeys.includes(String(overId))) {
      movePipelineItem(activeId as string, overId as PipelineLeadType["stage"]);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    // Capture the original stage reliably
    const originalStage = originalStageRef.current || activeItem?.stage || active.data.current?.item?.stage || DealStage.PROPOSAL;
    setActiveItem(null);
    originalStageRef.current = null;

    if (!over) {
      movePipelineItem(active.id as string, originalStage);
      return;
    }

    const activeId = active.id;

    // Always read from the most up-to-date store state directly,
    // since handleDragOver already moved the item to the new column synchronously.
    const currentStoreItems = useCRMStore.getState().pipelineItems;
    const movedItem = currentStoreItems.find(i => i.id === activeId);

    if (movedItem) {
      const targetStage = movedItem.stage;
      // Unified entry point for handling stage changes (from Drag & Drop or Dropdown)
      handleStageChange(movedItem, targetStage, originalStage);
    }
  };

  const handleStageChange = (deal: PipelineLeadType, targetStage: string, originalStage: string) => {
    // Prevent API call if dropped in the same column, but ensure visual state is correct
    if (targetStage === originalStage) {
      movePipelineItem(deal.id as string, originalStage as PipelineLeadType["stage"]);
      return;
    }

    if (!isSystemDealStage(targetStage)) {
      movePipelineItem(deal.id as string, originalStage as PipelineLeadType["stage"]);
      toast.info("Custom stage order and color are saved locally.", {
        description: "Moving deals into custom stages requires backend stage support.",
      });
      return;
    }

    if (targetStage === DealStage.LOST || targetStage === DealStage.WON) {
      setWonLostModal({
        isOpen: true,
        type: targetStage as DealStage.WON | DealStage.LOST,
        deal: { ...deal, stage: targetStage as PipelineLeadType["stage"] },
        originalStage: originalStage as PipelineLeadType["stage"]
      });
      return;
    }

    // Regular stage change
    setConfirmMoveModal({
      isOpen: true,
      deal: { ...deal, stage: originalStage as PipelineLeadType["stage"] },
      targetStage,
      originalStage,
    });
  };

  const handleConfirmMoveSubmit = (extra?: ConfirmMoveSubmitData) => {
    if (!confirmMoveModal.deal || !confirmMoveModal.targetStage || !confirmMoveModal.originalStage) return;
    
    const deal = confirmMoveModal.deal;
    const targetStage = confirmMoveModal.targetStage;
    const originalStage = confirmMoveModal.originalStage;
    const previousItems = useCRMStore.getState().pipelineItems;

    const stage = targetStage;
    const hasNegotiatedAmount = extra?.negotiatedAmount !== undefined;
    const nextProbability =
      stage === DealStage.NEGOTIATION ? 75 : stage === DealStage.PROPOSAL ? 25 : deal.probability;

    // Optimistically update stage, probability, and confirmed negotiated value
    setPipelineItems(
      previousItems.map((item) =>
        item.id === deal.id
          ? {
              ...item,
              stage: targetStage as PipelineLeadType["stage"],
              probability: nextProbability,
              ...(hasNegotiatedAmount
                ? {
                    valueAmount: extra.negotiatedAmount,
                    value: formatCurrency(extra.negotiatedAmount!),
                  }
                : {}),
            }
          : item
      )
    );
    
    updatePipelineItem({ 
      id: deal.id as string, 
      data: {
        stage,
        ...(hasNegotiatedAmount ? { value: extra.negotiatedAmount } : {}),
        ...(extra?.notes ? { notes: extra.notes } : {}),
      }
    }, {
      onSuccess: () => {
        if (originalStage === DealStage.WON) {
          toast.success(`Deal moved from Won to ${targetStage}.`, {
            description: "Customer status updated successfully.",
          });
        } else if (originalStage === DealStage.PROPOSAL && targetStage === DealStage.NEGOTIATION && hasNegotiatedAmount) {
          toast.success(`Deal moved to Negotiation · Confirmed price: ${formatCurrency(extra.negotiatedAmount!)}`);
        } else {
          toast.success(`Deal moved from ${originalStage} to ${targetStage}.`);
        }
        setConfirmMoveModal(prev => ({ ...prev, isOpen: false }));
      },
      onError: () => {
        setPipelineItems(previousItems);
        setConfirmMoveModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleConfirmMoveCancel = () => {
    if (confirmMoveModal.deal && confirmMoveModal.originalStage) {
      movePipelineItem(confirmMoveModal.deal.id as string, confirmMoveModal.originalStage as PipelineLeadType["stage"]);
    }
    setConfirmMoveModal(prev => ({ ...prev, isOpen: false }));
  };

  const handleWonLostSubmit = (data: WonLostSubmitData) => {
    if (!wonLostModal.deal || !wonLostModal.type) return;
    
    const stage = wonLostModal.type;
    
    // Update locally
    movePipelineItem(wonLostModal.deal.id as string, stage);

    updatePipelineItem({
      id: wonLostModal.deal.id as string,
      data: {
        stage,
        ...(stage === DealStage.WON 
            ? { wonReason: data.reason, wonDate: data.wonDate, projectWorkType: data.projectWorkType, actualRevenue: data.actualRevenue, notes: data.notes } 
            : { lostReason: data.reason, competitor: data.competitor, notes: data.notes })
      }
    }, {
      onSuccess: () => {
        if (wonLostModal.type === DealStage.WON) {
          toast.success(`Deal moved from ${wonLostModal.originalStage} to Won.`, {
            description: "Lead successfully converted to Customer.",
          });
        } else {
          if (wonLostModal.originalStage === DealStage.WON) {
            toast.success(`Deal moved from Won to Lost.`, {
              description: "Customer status updated successfully.",
            });
          } else {
            toast.success(`Deal moved from ${wonLostModal.originalStage} to Lost.`);
          }
        }
        setWonLostModal(prev => ({ ...prev, isOpen: false }));
      },
      onError: () => {
        if (wonLostModal.originalStage && wonLostModal.deal) {
          movePipelineItem(wonLostModal.deal.id as string, wonLostModal.originalStage);
        }
        setWonLostModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleWonLostCancel = () => {
    if (wonLostModal.deal && wonLostModal.originalStage) {
      // Revert the move
      movePipelineItem(wonLostModal.deal.id as string, wonLostModal.originalStage);
    }
    setWonLostModal(prev => ({ ...prev, isOpen: false }));
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col h-full">
      <PipelineToolbar
        onSearch={setSearchQuery}
        onSort={setSortValue}
        onFilter={setFilterValue}
      />

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div
          className={cn(
            "flex-1 min-h-0 gap-3.5 overflow-x-auto overflow-y-hidden pb-2 kanban-board-scroll items-stretch",
            activeStages.length <= 4
              ? "flex lg:grid lg:grid-cols-4 lg:overflow-x-visible"
              : "flex"
          )}
        >
          {activeStages.map((stage) => {
            const stageKey = getStageKey(stage);
            const stageItems = filteredItems.filter((item) => item.stage === stageKey);

            return (
              <PipelineColumn
                key={stageKey}
                title={stageKey}
                displayName={stage.name}
                color={stage.color}
                items={stageItems}
                compactGrid={activeStages.length <= 4}
                onSelectDeal={setSelectedDeal}
                onAddDeal={onAddDeal}
                onDeleteDeal={setDealToDelete}
              />
            );
          })}
        </div>

        <DragOverlay dropAnimation={{
          sideEffects: defaultDropAnimationSideEffects({
            styles: {
              active: {
                opacity: "0.5",
              },
            },
          }),
        }}>
          {activeItem ? (
            <PipelineCard item={activeItem} isOverlay />
          ) : null}
        </DragOverlay>
      </DndContext>
      
      {hasOpenedDealDrawer && (
        <DealDrawer 
          item={selectedDeal} 
          isOpen={!!selectedDeal} 
          onClose={() => setSelectedDeal(null)} 
          onStageChange={(deal, targetStage) => {
            setSelectedDeal(null);
            // Briefly timeout to allow drawer to close before opening the modal
            setTimeout(() => handleStageChange(deal, targetStage, deal.stage), 150);
          }}
          onDelete={(deal) => {
            setSelectedDeal(null);
            setTimeout(() => setDealToDelete(deal), 150);
          }}
        />
      )}
      
      <ConfirmMoveModal 
        isOpen={confirmMoveModal.isOpen}
        deal={confirmMoveModal.deal}
        targetStage={confirmMoveModal.targetStage}
        onClose={handleConfirmMoveCancel}
        onSubmit={handleConfirmMoveSubmit}
        isLoading={isUpdating}
      />

      <WonLostModal 
        isOpen={wonLostModal.isOpen}
        type={wonLostModal.type}
        deal={wonLostModal.deal}
        onClose={handleWonLostCancel}
        onSubmit={handleWonLostSubmit}
        isLoading={isUpdating}
      />

      <CRMDeleteDialog
        isOpen={!!dealToDelete}
        onOpenChange={(open) => {
          if (!open) setDealToDelete(null);
        }}
        itemName="Deal"
        description={
          dealToDelete ? (
            <>
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">{dealToDelete.name}</span>? This
              action cannot be undone.
            </>
          ) : undefined
        }
        isDeleting={isDeleting}
        onConfirm={() => {
          if (!dealToDelete) return;
          const targetId = dealToDelete.id;
          deleteDeal(targetId, {
            onSuccess: () => {
              const currentItems = useCRMStore.getState().pipelineItems;
              setPipelineItems(currentItems.filter((item) => item.id !== targetId));
              toast.success("Deal deleted successfully");
              setDealToDelete(null);
            },
          });
        }}
      />
    </div>
  );
};

export default PipelineBoard;
