"use client";

import React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import { ArrowRight, ArrowUpRight, TrendingUp, Users } from "lucide-react";
import { PerformanceType } from "@/shared/types/report";
import { 
  CRMDataTable, 
  CRMTableHeader, 
  CRMTableBody, 
  CRMTableRow, 
  CRMTableCell, 
  CRMTableHeaderCell,
} from "@/shared/components/crm";
import { useCurrency } from "@/shared/hooks/use-currency";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/shared/ui/card";
import { AppIcon } from "@/shared/components/icons/app-icon";
import { getInitials } from "@/shared/utils/formatters";

interface PerformanceTableProps {
  performance: PerformanceType[];
  onViewAll?: () => void;
}

const PerformanceTable = ({ performance, onViewAll }: PerformanceTableProps) => {
  const { formatCurrency } = useCurrency();

  const safeData = Array.isArray(performance) ? performance : [];

  return (
    <div
      className="w-full flex flex-col animate-in fade-in slide-in-from-bottom-2 duration-300"
    >
      <Card className="bg-card rounded-xl border-border/80 shadow-xs overflow-hidden w-full flex flex-col group">
        <CardHeader className="flex flex-row items-center justify-between p-5 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-600 border border-indigo-500/20 flex items-center justify-center shrink-0 shadow-xs transition-transform duration-300 group-hover:scale-105">
              <AppIcon name="team"icon={Users} size={18} className="text-indigo-600" />
            </div>
            <div>
              <CardTitle className="font-bold text-foreground text-base tracking-tight">Team Performance</CardTitle>
              <CardDescription className="text-muted-foreground text-xs mt-0.5">
                Detailed breakdown of sales representatives
              </CardDescription>
            </div>
          </div>
          {onViewAll && (
            <button
              onClick={onViewAll}
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer transition-colors"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <CRMDataTable containerClassName="border-0 shadow-none rounded-none w-full" className="w-full">
            <CRMTableHeader className="bg-muted border-b border-border">
              <CRMTableRow className="h-10 hover:bg-transparent">
                <CRMTableHeaderCell className="text-xs font-semibold text-muted-foreground pl-5">
                  Team Member
                </CRMTableHeaderCell>
                <CRMTableHeaderCell className="text-xs font-semibold text-muted-foreground">
                  Deals Closed
                </CRMTableHeaderCell>
                <CRMTableHeaderCell className="text-xs font-semibold text-muted-foreground">
                  Revenue
                </CRMTableHeaderCell>
                <CRMTableHeaderCell className="text-xs font-semibold text-muted-foreground">
                  Conversion
                </CRMTableHeaderCell>
                <CRMTableHeaderCell className="text-xs font-semibold text-muted-foreground pr-5 text-right">
                  Trend
                </CRMTableHeaderCell>
              </CRMTableRow>
            </CRMTableHeader>

            <CRMTableBody>
              {safeData.length === 0 ? (
                <CRMTableRow>
                  <CRMTableCell colSpan={5} className="h-24 text-center">
                    <div className="flex flex-col items-center justify-center text-muted-foreground space-y-1">
                      <Users className="h-6 w-6 text-muted-foreground/50" />
                      <p className="text-xs font-medium text-foreground">No team members recorded</p>
                    </div>
                  </CRMTableCell>
                </CRMTableRow>
              ) : (
                safeData.slice(0, 5).map((item) => (
                  <CRMTableRow key={item.id} className="hover:bg-muted/30 transition-colors h-14">
                    <CRMTableCell className="pl-5">
                      <div className="flex items-center gap-3">
                        <Avatar className="w-8 h-8 rounded-full border border-primary/20 bg-primary/10 flex items-center justify-center font-bold text-xs text-primary shrink-0">
                          <AvatarImage
                            src={item.avatar || undefined}
                            alt={item.name || "Member"}
                          />
                          <AvatarFallback className="bg-primary/10 text-primary rounded-full font-bold text-xs">
                            {getInitials(item.name, 'U')}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="font-bold text-foreground text-xs truncate">{item.name || "Member"}</p>
                          <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">
                            {item.role || "Team Member"}
                          </p>
                        </div>
                      </div>
                    </CRMTableCell>

                    <CRMTableCell>
                      <span className="text-xs font-bold text-foreground">{item.dealsClosed}</span>
                    </CRMTableCell>

                    <CRMTableCell>
                      <span className="text-xs font-bold text-foreground">
                        {formatCurrency(item.revenueValue || 0)}
                      </span>
                    </CRMTableCell>

                    <CRMTableCell>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600">
                        {item.conversionRate || "0%"}
                      </span>
                    </CRMTableCell>

                    <CRMTableCell className="pr-5 text-right">
                      {item.trend && item.trend !== "0%" && item.trend !== "0.0%" && item.trend !== "N/A" ? (
                        <div className={`flex items-center justify-end gap-1 text-xs font-semibold ${item.trendPositive ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>{item.trend}</span>
                          {item.trendPositive && <ArrowUpRight className="w-3.5 h-3.5" />}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </CRMTableCell>
                  </CRMTableRow>
                ))
              )}
            </CRMTableBody>
          </CRMDataTable>
        </CardContent>
      </Card>
    </div>
  );
};

export default React.memo(PerformanceTable);

