import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { DealStage, PipelineLeadType } from "@/shared/types/pipeline";
import { Loader2, X, Check, ArrowRight } from "lucide-react";
import { PIPELINE_STAGE_LABELS } from "@/shared/utils/formatters";
import { useCurrency } from "@/shared/hooks/use-currency";

export interface ConfirmMoveSubmitData {
  negotiatedAmount?: number;
  notes?: string;
}

interface ConfirmMoveModalProps {
  isOpen: boolean;
  onClose: () => void;
  deal: PipelineLeadType | null;
  targetStage: string | null;
  onSubmit: (data?: ConfirmMoveSubmitData) => void;
  isLoading?: boolean;
}

export function ConfirmMoveModal({ isOpen, onClose, deal, targetStage, onSubmit, isLoading }: ConfirmMoveModalProps) {
  const { CurrencyIcon, formatCurrency } = useCurrency();
  const [internalLoading, setInternalLoading] = useState(false);
  const [negotiatedAmount, setNegotiatedAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [amountError, setAmountError] = useState("");
  const [prevKey, setPrevKey] = useState<string>("");

  const modalKey = `${isOpen ? "open" : "closed"}:${deal?.id ?? ""}:${targetStage ?? ""}:${deal?.valueAmount ?? ""}`;
  if (modalKey !== prevKey) {
    setPrevKey(modalKey);
    setInternalLoading(false);
    setAmountError("");
    if (isOpen && deal) {
      setNegotiatedAmount(
        deal.valueAmount !== undefined && deal.valueAmount !== null
          ? String(deal.valueAmount)
          : ""
      );
      setNotes("");
    }
  }

  if (!isOpen || !deal || !targetStage) return null;

  const isProposalToNegotiation =
    deal.stage === DealStage.PROPOSAL && targetStage === DealStage.NEGOTIATION;
  const showLoading = isLoading || internalLoading;

  const handleLocalSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (isProposalToNegotiation) {
      const trimmed = negotiatedAmount.trim();
      const parsed = Number(trimmed);
      if (!trimmed || !Number.isFinite(parsed) || parsed < 0 || !/^\d+(\.\d{1,2})?$/.test(trimmed)) {
        setAmountError("Enter a valid non-negative amount (up to 2 decimal places).");
        return;
      }
      setAmountError("");
      setInternalLoading(true);
      onSubmit({
        negotiatedAmount: parsed,
        notes: notes.trim() || undefined,
      });
      return;
    }

    setInternalLoading(true);
    onSubmit();
  };

  const fromLabel = PIPELINE_STAGE_LABELS[deal.stage] || deal.stage;
  const toLabel = PIPELINE_STAGE_LABELS[targetStage] || targetStage;
  const previousAmount = Number(deal.valueAmount ?? 0) || 0;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-110 bg-background border-border rounded-xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            {isProposalToNegotiation ? "Move to Negotiation" : "Move Deal Stage"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground mt-1">
            {isProposalToNegotiation
              ? "Confirm the negotiated price for this deal. This becomes the final confirmed value."
              : "Confirm moving this opportunity to a new pipeline stage."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleLocalSubmit} className="space-y-3.5 py-2">
          <div className="p-3 bg-muted/30 rounded-lg border border-border/80">
            <p className="crm-type-overline text-muted-foreground uppercase tracking-wider font-bold mb-0.5">Opportunity</p>
            <p className="font-semibold text-sm text-foreground">{deal.name}</p>
            {deal.company && deal.company !== deal.name && (
              <p className="text-xs text-muted-foreground">{deal.company}</p>
            )}
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
            <div className="p-3 bg-muted/30 rounded-lg border border-border/80">
              <p className="crm-type-overline text-muted-foreground uppercase tracking-wider font-bold mb-0.5">Current Stage</p>
              <p className="font-semibold text-xs text-foreground truncate">{fromLabel}</p>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
            <div className="p-3 bg-primary/5 rounded-lg border border-primary/20">
              <p className="crm-type-overline text-primary uppercase tracking-wider font-bold mb-0.5">Target Stage</p>
              <p className="font-semibold text-xs text-primary truncate">{toLabel}</p>
            </div>
          </div>

          {isProposalToNegotiation && (
            <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Previous Proposed Amount</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {formatCurrency(previousAmount)}
                </span>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="negotiated-amount" required className="text-xs font-semibold text-foreground">
                  Confirmed Negotiated Amount
                </Label>
                <div className="relative">
                  <CurrencyIcon className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="negotiated-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={negotiatedAmount}
                    onChange={(event) => {
                      setNegotiatedAmount(event.target.value);
                      if (amountError) setAmountError("");
                    }}
                    placeholder="Enter confirmed price"
                    className="pl-9 bg-background tabular-nums"
                    autoFocus
                  />
                </div>
                {amountError && (
                  <p role="alert" className="text-xs text-destructive">
                    {amountError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="negotiation-notes" className="text-xs font-semibold text-muted-foreground">
                  Negotiation Note (optional)
                </Label>
                <Textarea
                  id="negotiation-notes"
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="e.g. Agreed discount or revised scope"
                  className="bg-background min-h-16 resize-y"
                />
              </div>
            </div>
          )}

          <DialogFooter className="mt-2 gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={showLoading} className="text-xs font-semibold cursor-pointer">
              <X className="w-3.5 h-3.5 mr-1.5" />
              Cancel
            </Button>
            <Button type="submit" variant="default" disabled={showLoading} className="text-xs font-semibold gap-1.5 cursor-pointer">
              {showLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {showLoading
                ? "Moving..."
                : isProposalToNegotiation
                  ? "Confirm Price & Move"
                  : "Confirm Move"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
