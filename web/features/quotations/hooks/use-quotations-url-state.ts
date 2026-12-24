import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export function useQuotationsUrlState() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const edit = params.get("edit");
    if (edit) {
      router.replace(`/quotations/${encodeURIComponent(edit)}/edit`);
    } else if (params.get("new") === "true") {
      const deal = params.get("dealId");
      router.replace(deal ? `/quotations/new?dealId=${encodeURIComponent(deal)}` : "/quotations/new");
    }
  }, [params, router]);
}
