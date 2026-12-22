import { useEffect } from "react";
import { QuotationType } from "@/shared/types/quotation";
import { useEntityUrlState } from "@/shared/hooks/use-entity-url-state";

export interface QuotationsUrlStateOptions {
  safeQuotations: QuotationType[];
  setIsAddModalOpen: (open: boolean) => void;
  setQuoteToEdit: (quote: QuotationType | null) => void;
}

/**
 * Syncs URL search parameters to modal/panel state on mount and param changes.
 */
export function useQuotationsUrlState({
  safeQuotations,
  setIsAddModalOpen,
  setQuoteToEdit,
}: QuotationsUrlStateOptions) {
  const { searchParams } = useEntityUrlState({
    setIsCreateModalOpen: setIsAddModalOpen,
    onOpenCreate: () => setQuoteToEdit(null)
  });

  // ?edit=<id>
  useEffect(() => {
    const editId = searchParams.get("edit");
    if (editId && safeQuotations.length > 0) {
      const q = safeQuotations.find(
        (item) => item.id === editId || item.quoteId === editId
      );
      if (q) {
        setQuoteToEdit(q);
        setIsAddModalOpen(true);
      }
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete("edit");
      window.history.replaceState({}, "", newUrl.toString());
    }
  }, [searchParams, safeQuotations, setIsAddModalOpen, setQuoteToEdit]);
}
