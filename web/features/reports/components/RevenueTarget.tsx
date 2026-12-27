"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { m } from "framer-motion";
import { ArrowUpRight, Settings, Target } from "lucide-react";
import { CRM_ROLES } from "@/shared/lib/auth/rbac/roles";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { useAuth } from "@/features/auth/components/auth-provider";
import { RevenueTargetType } from "@/shared/types/report";
import { CurrencyValue } from "@/shared/components/CurrencyValue";
import { useCurrency } from "@/shared/hooks/use-currency";
import { AppIcon } from "@/shared/components/icons/app-icon";

const RevenueTargetSettings = dynamic(
  () => import("@/features/settings/components/RevenueTargetSettings"),
  { ssr: false }
);

interface RevenueTargetProps {
  data: RevenueTargetType | null;
  onOpenSettings?: () => void;
}

const RevenueTarget = ({ data, onOpenSettings }: RevenueTargetProps) => {
  const { user, hasPermission } = useAuth();
  const canConfigure =
    hasPermission(PERMISSIONS.SETTINGS_MANAGE) &&
    (user?.role === CRM_ROLES.ADMIN || user?.isOrgOwner || user?.isSuperAdmin);
  const { CurrencyIcon } = useCurrency();
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  const currentRevenue = data?.revenue ?? 0;
  const targetRevenue = data?.target ?? 0;
  const hasTarget = targetRevenue > 0;
  const percentage = hasTarget ? Math.round((currentRevenue / targetRevenue) * 100) : 0;
  const remaining = hasTarget ? Math.max(0, targetRevenue - currentRevenue) : 0;
  const isOnTrack = hasTarget && percentage >= 100;

  const CurrencyBgIcon = CurrencyIcon;

  const handleOpenSettings = () => {
    if (onOpenSettings) {
      onOpenSettings();
      return;
    }
    setIsConfigOpen(true);
  };

  return (
    <div className="min-w-0 h-full flex flex-col">
      <Card className="relative bg-primary text-primary-foreground rounded-2xl border border-primary/20 shadow-md overflow-hidden group min-w-0 h-full flex-1 flex flex-col justify-between">
        {/* Large Decorative Translucent Currency Icon in Background */}
        <CurrencyBgIcon
          aria-hidden="true"
          className="absolute -right-8 -bottom-8 w-56 h-56 sm:w-64 sm:h-64 text-primary-foreground/[0.09] -rotate-12 pointer-events-none select-none transition-transform duration-500 group-hover:scale-105 group-hover:-rotate-6"
        />

        {/* Subtle Ambient Highlight Overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-black/20 pointer-events-none"
        />

        <CardHeader className="relative z-10 flex flex-row items-center justify-between p-5 pb-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-primary-foreground/20 text-primary-foreground rounded-xl flex items-center justify-center shadow-inner border border-primary-foreground/20 backdrop-blur-md shrink-0 transition-transform duration-300 group-hover:scale-105">
              <AppIcon name="target" icon={Target} size={18} className="text-primary-foreground" />
            </div>
            <div>
              <CardTitle className="font-bold text-primary-foreground text-base tracking-tight">
                Goal Progress
              </CardTitle>
              <CardDescription className="text-primary-foreground/80 text-xs mt-0.5">
                Revenue target progress
              </CardDescription>
            </div>
          </div>

          {(canConfigure || onOpenSettings) && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleOpenSettings}
              aria-label="Configure revenue target"
              title="Configure revenue target"
              className="w-8 h-8 rounded-lg text-primary-foreground/85 hover:text-primary-foreground hover:bg-primary-foreground/20 transition-colors cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" />
            </Button>
          )}
        </CardHeader>

        <CardContent className="relative z-10 p-5 pt-2 flex flex-col justify-between gap-5 min-w-0 flex-1">
          {!hasTarget ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 gap-3">
              <div className="w-11 h-11 rounded-xl bg-primary-foreground/15 border border-primary-foreground/20 backdrop-blur-md flex items-center justify-center">
                <Target className="w-5 h-5 text-primary-foreground" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-primary-foreground">
                  No revenue target set
                </p>
                <p className="text-xs text-primary-foreground/80 tabular-nums">
                  Current revenue: <CurrencyValue value={currentRevenue} />
                </p>
              </div>
              {(canConfigure || onOpenSettings) && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleOpenSettings}
                  className="mt-1 bg-primary-foreground text-primary hover:bg-primary-foreground/90 font-semibold rounded-lg shadow-xs cursor-pointer gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Configure target</span>
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-4 min-w-0 pt-1">
                {/* Revenue Numbers */}
                <div className="flex items-end justify-between gap-3 min-w-0">
                  <div className="min-w-0">
                    <p className="crm-type-caption font-semibold text-primary-foreground/80 uppercase tracking-wider mb-1">
                      Current Revenue
                    </p>
                    <h3 className="text-2xl sm:text-3xl font-extrabold text-primary-foreground tracking-tight tabular-nums truncate">
                      <CurrencyValue value={currentRevenue} />
                    </h3>
                  </div>
                  <div className="text-right min-w-0">
                    <p className="crm-type-caption font-semibold text-primary-foreground/80 uppercase tracking-wider mb-1">
                      Target
                    </p>
                    <h4 className="text-lg sm:text-xl font-bold text-primary-foreground/90 tracking-tight tabular-nums truncate">
                      <CurrencyValue value={targetRevenue} />
                    </h4>
                  </div>
                </div>

                {/* Progress Bar & Status */}
                <div className="space-y-2 min-w-0">
                  <div className="relative h-2.5 w-full bg-black/25 rounded-full overflow-hidden shadow-inner border border-primary-foreground/15">
                    <m.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(percentage, 100)}%` }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                      className="h-full bg-primary-foreground rounded-full shadow-xs"
                    />
                  </div>

                  <div className="flex justify-between items-center text-xs font-semibold">
                    <span className="text-primary-foreground tabular-nums">
                      {percentage}% achieved
                    </span>
                    <span className="flex items-center gap-0.5 text-primary-foreground/90">
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      {isOnTrack ? "Target reached" : "In progress"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Stat Cards */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 bg-black/20 backdrop-blur-md rounded-xl border border-primary-foreground/15 space-y-0.5 min-w-0">
                  <p className="crm-type-overline font-bold text-primary-foreground/75 uppercase tracking-wider">
                    Remaining
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-primary-foreground tabular-nums truncate">
                    <CurrencyValue value={remaining} />
                  </p>
                </div>
                <div className="p-3.5 bg-primary-foreground/15 backdrop-blur-md rounded-xl border border-primary-foreground/25 space-y-0.5 min-w-0">
                  <p className="crm-type-overline font-bold text-primary-foreground/85 uppercase tracking-wider">
                    Attainment
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-primary-foreground tabular-nums truncate">
                    {data?.change || `${percentage}%`}
                  </p>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {!onOpenSettings && (
        <Dialog open={isConfigOpen} onOpenChange={setIsConfigOpen}>
          <DialogContent
            onOpenAutoFocus={(e) => e.preventDefault()}
            className="w-full sm:max-w-2xl max-h-[85vh] p-0 flex flex-col overflow-hidden gap-0 bg-background rounded-2xl border border-border shadow-lg"
          >
            <DialogHeader className="sr-only">
              <DialogTitle>Revenue Target Settings</DialogTitle>
              <DialogDescription>
                Configure organizational and team revenue goals.
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 overflow-y-auto">
              {isConfigOpen && <RevenueTargetSettings embedded />}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default RevenueTarget;
