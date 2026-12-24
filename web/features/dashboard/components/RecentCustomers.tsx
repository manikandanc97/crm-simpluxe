"use client";

import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { useAuth } from "@/features/auth/components/auth-provider";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { UserPlus, Users, ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { getOrgAvatarColor } from "@/shared/utils/avatar-colors";
import { cn } from "@/shared/lib/utils";
import { useCustomers } from "@/shared/hooks/use-dashboard";
import { useRouter } from "next/navigation";
import React, { useMemo } from "react";
import { CustomerType, CustomersDataType } from "@/shared/types/customer";

export default function RecentCustomers({ data: initialData }: { data?: CustomersDataType }) {
  const { hasPermission } = useAuth();
  const router = useRouter();
  const { data: fetchedData, isLoading } = useCustomers();
  const data = initialData ?? fetchedData;

  const recentCustomers = useMemo(() => {
    const allCustomers: CustomerType[] = Array.isArray(data?.customers)
      ? data.customers
      : Array.isArray(data)
        ? data
        : [];
    return [...allCustomers]
      .sort((a, b) => new Date(b.lastContactAt || 0).getTime() - new Date(a.lastContactAt || 0).getTime())
      .slice(0, 5);
  }, [data]);

  return (
    <div className="w-full h-full">
      <CRMCard
        animate={false}
        noPadding
        className="h-full flex flex-col bg-gradient-to-br from-card to-background/50"
      >
        <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-primary/10 text-primary rounded-xl border border-primary/20 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <CardTitle>Recent Customers</CardTitle>
              <p className="text-muted-foreground text-xs font-medium mt-0.5 truncate">
                Latest active accounts
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/contacts?type=customer")}
            className="text-primary font-bold text-xs uppercase tracking-widest hover:bg-primary/10 rounded-xl px-3 h-8 shrink-0 cursor-pointer"
          >
            View All
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="px-6 pb-6 pt-0 flex-1 min-h-0 flex flex-col overflow-y-auto custom-scrollbar">
          {recentCustomers.length === 0 && !isLoading ? (
            <EmptyState size="sm"
              icon={Users}
              title="No customers yet"
              description="Start converting leads into customers."
              primaryAction={hasPermission(PERMISSIONS.CUSTOMERS_CREATE) ? { label: "Add customer", icon: UserPlus, href: "/contacts?type=customer&new=true" } : undefined}
            />
          ) : (
            <div className="space-y-3">
              {recentCustomers.map((customer, index) => {
                const color = getOrgAvatarColor(customer.name || "Customer");
                const statusVariant =
                  customer.status === "ACTIVE"
                    ? "emerald"
                    : customer.status === "PREMIUM"
                      ? "indigo"
                      : "neutral";

                return (
                  <div
                    key={customer.id}
                    style={{ animationDelay: `${100 + index * 50}ms` }}
                    className="group flex items-center justify-between cursor-pointer animate-in fade-in slide-in-from-left-2 duration-300 fill-mode-both p-2 -mx-2 rounded-xl hover:bg-muted/40 transition-colors"
                    onClick={() => router.push("/contacts?type=customer")}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          "w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm shadow-xs border shrink-0",
                          color.bg,
                          color.text,
                          color.border
                        )}
                      >
                        {customer.name?.charAt(0).toUpperCase() || "C"}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors truncate">
                          {customer.name}
                        </h4>
                        <p className="text-xs font-medium text-muted-foreground truncate">
                          {customer.company || customer.email || "No company"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center shrink-0">
                      <StatusBadge status={customer.status || "ACTIVE"} variant={statusVariant} />
                      <button
                        type="button"
                        aria-label="View customer"
                        className="w-0 overflow-hidden opacity-0 group-hover:w-8 group-hover:ml-2 group-hover:opacity-100 h-8 flex items-center justify-center bg-muted hover:bg-primary/10 text-muted-foreground hover:text-primary rounded-lg transition-all cursor-pointer shrink-0"
                      >
                        <ArrowUpRight className="w-4 h-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </CRMCard>
    </div>
  );
}
