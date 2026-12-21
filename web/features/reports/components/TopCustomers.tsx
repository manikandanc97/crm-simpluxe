"use client";

import React from "react";
import { Crown, Users } from "lucide-react";
import { TopCustomerType } from "@/shared/types/report";
import { useCurrency } from "@/shared/hooks/use-currency";
import { ReportWidgetCard } from "./ReportWidgetCard";

interface TopCustomersProps {
  data: TopCustomerType[];
  loading?: boolean;
}

const TopCustomers = ({ data }: TopCustomersProps) => {
  const { formatCurrency } = useCurrency();
  const safeData = Array.isArray(data) ? data : [];

  return (
    <ReportWidgetCard
      title="Top Customers"
      description="Highest revenue generating clients"
      icon={Crown}
      iconName="topCustomers"
      iconContainerClassName="bg-warning/10 text-warning border-warning/20"
      iconClassName="text-warning"
    >
      {safeData.length === 0 ? (
        <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center p-4">
          <div className="w-10 h-10 rounded-full bg-muted/60 flex items-center justify-center text-muted-foreground mb-2">
            <Users className="w-5 h-5 opacity-60" />
          </div>
          <p className="text-xs font-semibold text-foreground">No customers yet</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Win deals to see top revenue clients here</p>
        </div>
      ) : (
        <div className="space-y-3">
          {safeData.slice(0, 5).map((customer, index) => (
            <div
              key={customer.id || index}
              className="flex items-center gap-3 p-2.5 rounded-xl bg-muted/20 border border-border/40 hover:bg-muted/40 transition-colors"
            >
              <div className="w-7 h-7 rounded-lg bg-warning/15 text-warning font-bold text-xs flex items-center justify-center shrink-0">
                #{index + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground truncate">
                  {customer.name || customer.company || `Customer ${index + 1}`}
                </p>
                <p className="text-[11px] font-bold text-muted-foreground mt-0.5">
                  {formatCurrency(customer.revenue || 0)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </ReportWidgetCard>
  );
};

export default React.memo(TopCustomers);
