import { useCallback, useMemo } from "react";
import { IndianRupee } from "lucide-react";
import {
  formatCompactCurrency as canonicalFormatCompactCurrency,
  formatCurrency as canonicalFormatCurrency,
  FormatCurrencyOptions,
} from "@/shared/utils/formatters";

export function useCurrency() {
  const currency = "INR";

  const formatCurrency = useCallback(
    (
      value: number | string | undefined | null,
      optionsOrCode?: FormatCurrencyOptions | string
    ) => {
      return canonicalFormatCurrency(value, optionsOrCode);
    },
    []
  );

  const formatCompactCurrency = useCallback(
    (
      value: number | string | undefined | null,
      optionsOrCode?: Omit<FormatCurrencyOptions, "compact"> | string
    ) => {
      return canonicalFormatCompactCurrency(value, optionsOrCode);
    },
    []
  );

  const CurrencyIcon = IndianRupee;
  const currencySymbol = "₹";
  const currencyCode = "INR";

  return useMemo(
    () => ({
      currency,
      formatCurrency,
      formatCompactCurrency,
      currencySymbol,
      currencyCode,
      CurrencyIcon,
    }),
    [formatCurrency, formatCompactCurrency, CurrencyIcon]
  );
}

