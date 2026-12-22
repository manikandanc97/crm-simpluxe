"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, ReceiptText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/components/StatusBadge";
import { useInvoices } from "@/shared/hooks/use-invoices";
import { useCurrency } from "@/shared/hooks/use-currency";

const EXCLUDED_STATUSES = new Set(["PAID", "CANCELLED", "VOID", "REFUNDED", "DRAFT"]);

export default function OutstandingPaymentsWidget() {
  const { data } = useInvoices({ limit: 10 });
  const { formatCurrency } = useCurrency();

  const { outstanding, totalOutstanding, overdueCount } = useMemo(() => {
    const invoices = Array.isArray(data?.invoices) ? data.invoices : [];
    const open = invoices.filter((inv) => {
      const status = String(inv.status || "").toUpperCase();
      const balance = Number(inv.balanceAmount ?? 0);
      return !EXCLUDED_STATUSES.has(status) && balance > 0;
    });

    const serverStats = data?.stats;
    const total =
      serverStats !== undefined
        ? Number(
            serverStats.totalOutstanding ??
              (serverStats.totalPending || 0) + (serverStats.totalOverdue || 0)
          )
        : open.reduce((sum, inv) => sum + (Number(inv.balanceAmount) || 0), 0);
    const overdue =
      serverStats !== undefined
        ? Number(serverStats.overdueCount || 0)
        : open.filter((inv) => String(inv.status || "").toUpperCase() === "OVERDUE")
            .length;

    return {
      outstanding: open.slice(0, 4),
      totalOutstanding: total,
      overdueCount: overdue,
    };
  }, [data]);

  return (
    <Card className="bg-card border-border rounded-xl shadow-xs h-full flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between p-4 sm:p-5 pb-3 gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="inline-flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/15 shrink-0">
            <ReceiptText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-sm sm:text-base font-semibold text-foreground truncate">
              Outstanding Payments
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              {totalOutstanding > 0
                ? `${formatCurrency(totalOutstanding)} due${overdueCount > 0 ? ` · ${overdueCount} overdue` : ""}`
                : "Unpaid invoices requiring follow-up"}
            </CardDescription>
          </div>
        </div>
        <Button asChild variant="ghost" size="sm" className="h-8 text-xs shrink-0 gap-1">
          <Link href="/invoices">
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 pt-0 flex-1 flex flex-col">
        {outstanding.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-6 text-center border border-dashed border-border rounded-lg bg-muted/20">
            <p className="text-sm font-medium text-foreground">No outstanding payments</p>
            <p className="text-xs text-muted-foreground mt-1">
              All issued invoices are settled or none have been sent yet.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {outstanding.map((inv) => {
              const name =
                inv.customer?.name || inv.company?.name || inv.invoiceNumber || "Invoice";
              const subtitle = inv.dueDate
                ? `Due ${new Date(inv.dueDate).toLocaleDateString()}`
                : inv.invoiceNumber || "No due date";
              return (
                <li
                  key={inv.id}
                  className="py-2.5 flex items-center justify-between gap-3 min-w-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{name}</p>
                    <p className="text-xs text-muted-foreground truncate">{subtitle}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={String(inv.status || "SENT")} />
                    <span className="text-sm font-semibold text-foreground tabular-nums">
                      {formatCurrency(Number(inv.balanceAmount) || 0)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
