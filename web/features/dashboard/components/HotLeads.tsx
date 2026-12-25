"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Flame,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { useCurrency } from "@/shared/hooks/use-currency";
import { useHotLeads } from "@/shared/hooks/use-dashboard";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { Button } from "@/shared/ui/button";
import { CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Skeleton } from "@/shared/ui/skeleton";

function parseLeadValue(raw: string | number | null | undefined): number {
  const num = Number(String(raw ?? "").replace(/[^0-9.-]+/g, ""));
  return Number.isFinite(num) ? num : 0;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "L";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

export default function HotLeads() {
  const { hasPermission } = useAuth();
  const router = useRouter();
  const { data, isPending, isError } = useHotLeads();
  const leads = data?.leads ?? [];
  const { formatCurrency } = useCurrency();

  const totalValue = leads.reduce(
    (sum, lead) => sum + parseLeadValue(lead.value),
    0
  );

  return (
    <div className="w-full h-full">
      <CRMCard
        animate={false}
        noPadding
        className="h-full min-h-[420px] flex flex-col"
      >
        <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-5 shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-warning/10 text-warning rounded-xl border border-warning/20 shrink-0">
              <Flame className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <CardTitle>Hot Leads</CardTitle>
              <p className="text-muted-foreground text-xs font-medium mt-0.5 truncate">
                {!isPending && leads.length > 0
                  ? `${leads.length} high-intent ${leads.length === 1 ? "opportunity" : "opportunities"}`
                  : "Top high-intent opportunities"}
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
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </CardHeader>

        <CardContent className="px-6 pb-6 pt-0 flex-1 min-h-0 flex flex-col">
          {isPending ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading hot leads">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/60 p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Skeleton className="size-10 rounded-xl shrink-0" />
                    <div className="space-y-2 flex-1 min-w-0">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-44 max-w-full" />
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="space-y-1.5 flex flex-col items-end">
                      <Skeleton className="h-4 w-20" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                    <Skeleton className="size-8 rounded-lg shrink-0" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <EmptyState
              size="sm"
              className="flex-1"
              icon={Flame}
              title="Unable to load hot leads"
              description="Please refresh the dashboard or view the leads module directly."
              secondaryAction={{ label: "View leads", icon: ArrowRight, href: "/leads" }}
            />
          ) : leads.length === 0 ? (
            <EmptyState
              size="sm"
              className="flex-1"
              icon={Flame}
              title="No hot leads"
              description="High-intent opportunities will surface here as leads score higher."
              primaryAction={
                hasPermission(PERMISSIONS.LEADS_CREATE)
                  ? { label: "Add lead", icon: UserPlus, href: "/leads?type=lead&new=true" }
                  : undefined
              }
              secondaryAction={
                !hasPermission(PERMISSIONS.LEADS_CREATE)
                  ? { label: "View leads", icon: ArrowRight, href: "/leads" }
                  : undefined
              }
            />
          ) : (
            <div className="flex flex-1 flex-col gap-4">
              <div className="space-y-2.5">
                {leads.map((lead, index) => {
                  const displayName = lead.name?.trim() || "Untitled Lead";
                  const numericValue = parseLeadValue(lead.value);
                  const href = lead.name?.trim()
                    ? `/leads?search=${encodeURIComponent(lead.name.trim())}`
                    : "/leads";

                  return (
                    <Link
                      key={lead.id}
                      href={href}
                      style={{ animationDelay: `${80 + index * 45}ms` }}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/60 p-3.5 transition-all duration-200 hover:border-primary/30 hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring animate-in fade-in slide-in-from-left-2 fill-mode-both"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="relative shrink-0">
                          <div className="size-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center text-xs font-bold tracking-tight transition-colors group-hover:bg-primary/15">
                            {getInitials(displayName)}
                          </div>
                          {lead.score > 90 && (
                            <span
                              className="absolute -bottom-1 -right-1 bg-background rounded-full p-0.5"
                              title="Verified high score"
                            >
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-success"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors truncate leading-snug">
                            {displayName}
                          </h4>
                          <p className="text-xs font-medium text-muted-foreground truncate mt-0.5">
                            {lead.company?.trim() || "No company added"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex flex-col items-end gap-1">
                          <span className="font-bold text-foreground text-sm tabular-nums leading-none">
                            {formatCurrency(numericValue)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/15 px-2 py-0.5 text-xs font-semibold text-warning-foreground tabular-nums leading-none">
                            <Flame className="w-3 h-3 shrink-0 text-warning" aria-hidden="true" />
                            {lead.score} Score
                          </span>
                        </div>
                        <span
                          aria-hidden="true"
                          className="size-8 rounded-lg border border-border/60 bg-muted/40 text-muted-foreground flex items-center justify-center transition-colors group-hover:border-primary/30 group-hover:bg-primary/10 group-hover:text-primary shrink-0"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className="mt-auto flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/25 px-4 py-3">
                <span className="text-xs font-medium text-muted-foreground">
                  Total value ({leads.length} {leads.length === 1 ? "lead" : "leads"})
                </span>
                <span className="text-sm font-bold text-foreground tabular-nums">
                  {formatCurrency(totalValue)}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </CRMCard>
    </div>
  );
}












