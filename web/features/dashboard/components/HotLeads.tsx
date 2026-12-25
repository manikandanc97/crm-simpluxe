"use client";

import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { useAuth } from "@/features/auth/components/auth-provider";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { UserPlus, Flame, ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { useHotLeads } from "@/shared/hooks/use-dashboard";
import { useCurrency } from "@/shared/hooks/use-currency";
import { useRouter } from "next/navigation";

export default function HotLeads() {
  const { hasPermission } = useAuth();
  const router = useRouter();
  const { data } = useHotLeads();
  const leads = data?.leads ?? [];
  const { formatCurrency } = useCurrency();

  return (
    <div className="w-full h-full">
      <CRMCard
        animate={false}
        noPadding
        className="h-full min-h-[420px] flex flex-col"
      >
        <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-warning/10 text-warning rounded-xl border border-warning/20 shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <CardTitle>Hot Leads</CardTitle>
              <p className="text-muted-foreground text-xs font-medium mt-0.5 truncate">
                Top high-intent opportunities
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/leads")}
            className="text-primary font-bold text-xs uppercase tracking-widest hover:bg-primary/10 rounded-xl px-3 h-8 shrink-0 cursor-pointer"
          >
            View All
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="px-6 pb-6 pt-0 flex-1 min-h-0 flex flex-col">
          {leads.length === 0 ? (
            <EmptyState
              size="sm"
              className="flex-1"
              icon={Flame}
              title="No hot leads"
              description="High-intent opportunities will surface here as leads score higher."
              primaryAction={hasPermission(PERMISSIONS.LEADS_CREATE) ? { label: "Add lead", icon: UserPlus, href: "/leads?type=lead&new=true" } : undefined}
              secondaryAction={!hasPermission(PERMISSIONS.LEADS_CREATE) ? { label: "View leads", icon: ArrowRight, href: "/leads" } : undefined}
            />
          ) : (
            <div className="space-y-3">
              {leads.map((lead, index) => (
                <div
                  key={lead.id}
                  style={{ animationDelay: `${100 + index * 50}ms` }}
                  className="group flex items-center justify-between p-2 -mx-2 rounded-xl hover:bg-muted/40 transition-colors cursor-pointer animate-in fade-in slide-in-from-left-2 duration-300 fill-mode-both"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center font-bold text-muted-foreground shadow-sm">
                        {lead.name.charAt(0)}
                      </div>
                      {lead.score > 90 && (
                        <div className="absolute -bottom-1 -right-1 bg-background rounded-full p-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm text-foreground group-hover:text-warning transition-colors truncate">{lead.name}</h4>
                      <p className="text-xs font-medium text-muted-foreground truncate">{lead.company}</p>
                    </div>
                  </div>
                  <div className="flex items-center shrink-0">
                    <div className="text-right">
                      <span className="block font-bold text-foreground text-sm">{formatCurrency(Number(String(lead.value).replace(/[^0-9.-]+/g,"")))}</span>
                      <span className="text-[10px] font-bold text-warning flex items-center justify-end gap-0.5">
                        <Flame className="w-3 h-3" /> {lead.score} Score
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="View lead"
                      className="w-0 overflow-hidden opacity-0 group-hover:w-8 group-hover:ml-2 group-hover:opacity-100 h-8 flex items-center justify-center bg-muted hover:bg-warning/10 text-muted-foreground hover:text-warning rounded-lg transition-[width,margin,opacity,background-color,color] cursor-pointer shrink-0"
                    >
                      <ArrowUpRight className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </CRMCard>
    </div>
  );
}












