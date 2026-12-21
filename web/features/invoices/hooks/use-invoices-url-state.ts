import { useEntityUrlState, UseEntityUrlStateOptions } from "@/shared/hooks/use-entity-url-state";

export type UseInvoicesUrlStateOptions = UseEntityUrlStateOptions;

export function useInvoicesUrlState(options?: UseInvoicesUrlStateOptions) {
  const state = useEntityUrlState(options);
  
  return {
    ...state,
    isNewInvoiceRequested: state.isNewEntityRequested,
  };
}
