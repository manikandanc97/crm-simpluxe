"use client";

import React from "react";
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
} from "recharts";
import { TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/shared/ui/card";
import { RevenueChartPointType } from "@/shared/types/report";
import { ChartContainer } from "@/shared/components/charts/ChartContainer";
import { useCurrency } from "@/shared/hooks/use-currency";

import { AppIcon } from "@/shared/components/icons/app-icon";

interface RevenueChartProps {
  data: RevenueChartPointType[];
  loading?: boolean;
}

const RevenueChart = ({ data, loading }: RevenueChartProps) => {
  const { formatCurrency, formatCompactCurrency, currencySymbol } = useCurrency();

  const hasData = Boolean(data && data.some((d) => (d.total || 0) > 0));

  return (
    <div
      className="min-w-0 h-full flex flex-col animate-in fade-in slide-in-from-bottom-2 duration-300"
    >
      <Card className="bg-card rounded-xl border-border/80 shadow-xs overflow-hidden group min-w-0 h-full flex-1 flex flex-col gap-0">
        <CardHeader className="flex flex-row items-center justify-between p-4 pb-2 sm:p-5 sm:pb-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 shadow-xs transition-transform duration-300 group-hover:scale-105">
              <AppIcon name="trendingUp" icon={TrendingUp} size={18} className="text-primary" />
            </div>
            <div className="min-w-0">
              <CardTitle className="font-bold text-foreground text-base tracking-tight">Revenue Trend</CardTitle>
              <CardDescription className="text-muted-foreground text-xs mt-0.5">Collected payments for the selected period</CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 pt-2 sm:p-5 sm:pt-2 min-w-0 flex-1 flex flex-col justify-between gap-2">
          <div className="w-full min-w-0 flex-1 min-h-52 sm:min-h-60">
            <ChartContainer 
              height="100%" 
              minHeight={210}
              loading={loading}
              hasData={hasData}
              emptyMessage="No revenue recorded for this period"
              skeletonType="area"
              className="w-full h-full min-w-0"
            >
              <AreaChart data={data} margin={{ top: 10, right: 12, left: -10, bottom: 8 }}>
                <defs>
                  <linearGradient id="colorRevenueTrend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-positive)" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="var(--chart-positive)" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-muted/30" />
                <XAxis 
                  dataKey="name" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: 'var(--chart-neutral)', fontSize: 11, fontWeight: 500 }} 
                  dy={8}
                  interval="preserveStartEnd"
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: 'var(--chart-neutral)', fontSize: 11, fontWeight: 500 }} 
                  tickFormatter={(value) => formatCompactCurrency(value)}
                />
                <Tooltip 
                  cursor={{ 
                    stroke: 'var(--chart-positive)', 
                    strokeWidth: 1.5, 
                    strokeDasharray: '4 4' 
                  }} 
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid color-mix(in srgb, var(--chart-positive) 20%, transparent)",
                    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1)",
                    padding: "10px 14px",
                    backgroundColor: "color-mix(in srgb, var(--foreground) 95%, transparent)",
                    backdropFilter: "blur(8px)",
                    color: "var(--background)",
                  }}
                  itemStyle={{
                    color: "var(--chart-positive)",
                    fontWeight: 700,
                    fontSize: "14px",
                  }}
                  labelStyle={{
                    color: "color-mix(in srgb, var(--background) 70%, transparent)",
                    fontWeight: 600,
                    fontSize: "11px",
                    marginBottom: "4px",
                  }}
                  formatter={(value) => [formatCurrency(value as number), "Revenue"]}
                />
                <Area 
                  type="monotone" 
                  dataKey="total" 
                  stroke="var(--chart-positive)" 
                  strokeWidth={2.5}
                  fillOpacity={1} 
                  fill="url(#colorRevenueTrend)" 
                  animationDuration={1200}
                  activeDot={{ 
                    r: 5, 
                    fill: "var(--chart-positive)", 
                    stroke: "var(--background)", 
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ChartContainer>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground font-medium">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-primary" />
            <span>Revenue ({currencySymbol})</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default React.memo(RevenueChart);

