import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/shared/ui/card";
import { AppIcon } from "@/shared/components/icons/app-icon";
import { LucideIcon } from "lucide-react";

export interface ReportWidgetCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  iconName: string;
  iconContainerClassName?: string;
  iconClassName?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export const ReportWidgetCard = ({
  title,
  description,
  icon,
  iconName,
  iconContainerClassName,
  iconClassName,
  headerRight,
  children
}: ReportWidgetCardProps) => {
  return (
    <div className="h-full flex flex-col min-w-0 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <Card className="bg-card rounded-xl border-border/80 shadow-xs overflow-hidden h-full flex flex-col flex-1 group">
        <CardHeader className="flex flex-row items-center justify-between p-5 pb-3">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 shadow-xs transition-transform duration-300 group-hover:scale-105 ${iconContainerClassName}`}>
              <AppIcon name={iconName} icon={icon} size={18} className={iconClassName} />
            </div>
            <div>
              <CardTitle className="font-bold text-foreground text-base tracking-tight">{title}</CardTitle>
              <CardDescription className="text-muted-foreground text-xs mt-0.5">{description}</CardDescription>
            </div>
          </div>
          {headerRight}
        </CardHeader>
        <CardContent className="p-5 pt-0 min-w-0 flex-1 overflow-y-auto flex flex-col">
          {children}
        </CardContent>
      </Card>
    </div>
  );
};
