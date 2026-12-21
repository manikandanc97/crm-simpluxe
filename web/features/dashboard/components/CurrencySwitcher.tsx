"use client";

import { Button } from "@/shared/ui/button";

export default function CurrencySwitcher() {
  return (
    <Button 
      variant="ghost" 
      className="hidden sm:flex items-center gap-1.5 h-10 px-3 font-semibold text-xs rounded-xl border border-transparent hover:border-border/60 hover:bg-muted/60 text-sidebar-foreground/80 transition-all duration-150 cursor-default"
    >
      <span>INR</span>
      <span className="text-muted-foreground text-[11px] font-medium">
        (₹)
      </span>
    </Button>
  );
}
