import React from "react";
import { type NavGroup, type NavItem } from "@/shared/lib/auth/rbac";

export interface SidebarHeaderConfig {
  title: string;
  subtitle?: string;
  badge?: {
    text: string;
    icon?: React.ComponentType<{ className?: string }>;
    className?: string;
  };
  badgeElement?: React.ReactNode;
  collapsedTag?: string;
  logo?: React.ReactNode;
}

export interface BaseSidebarProps {
  groups: NavGroup[];
  header: SidebarHeaderConfig;
  footer?: React.ReactNode;
  collapsedFooter?: React.ReactNode;
  isMobile?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  variant?: "primary" | "emerald";
  activeLayoutIdPrefix?: string;
  className?: string;
}

export interface SidebarThemeClasses {
  logoBox: string;
  logoBoxHover: string;
  collapsedLogoBox: string;
  collapsedTag: string;
  badge: string;
  toggleBtn: string;
  itemActiveText: string;
  itemActiveBg: string;
  itemActiveCollapsedBg: string;
  activePill: string;
}

export interface SidebarItemComponentProps {
  item: NavItem;
  isActive: boolean;
  themeClasses: SidebarThemeClasses;
  activeLayoutIdPrefix: string;
}

export const SIDEBAR_THEMES: Record<"primary" | "emerald", SidebarThemeClasses> = {
  emerald: {
    logoBox: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 shadow-xs",
    logoBoxHover: "hover:bg-emerald-500/15 dark:hover:bg-emerald-500/25",
    collapsedLogoBox:
      "bg-emerald-500/10 dark:bg-emerald-500/20 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/30",
    collapsedTag: "text-emerald-600 dark:text-emerald-400",
    badge: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    toggleBtn:
      "bg-emerald-500/8 hover:bg-emerald-500/15 text-emerald-600/60 hover:text-emerald-600",
    itemActiveText: "text-emerald-600 dark:text-emerald-400",
    itemActiveBg:
      "bg-emerald-500/[0.09] dark:bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/15 dark:ring-emerald-400/20 shadow-xs",
    itemActiveCollapsedBg:
      "bg-emerald-500/15 dark:bg-emerald-500/20 border-emerald-500/20",
    activePill:
      "bg-emerald-600 dark:bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.45)]",
  },
  primary: {
    logoBox: "bg-primary/[0.08] text-primary border-primary/20 shadow-xs",
    logoBoxHover: "group-hover/ws:bg-primary/15",
    collapsedLogoBox:
      "bg-primary/10 dark:bg-primary/20 hover:bg-primary/20 dark:hover:bg-primary/30",
    collapsedTag: "text-primary",
    badge: "bg-primary/15 text-primary",
    toggleBtn:
      "bg-primary/8 hover:bg-primary/15 text-primary/60 hover:text-primary",
    itemActiveText: "text-sidebar-primary",
    itemActiveBg:
      "bg-sidebar-primary/[0.08] dark:bg-sidebar-primary/15 ring-1 ring-inset ring-sidebar-primary/15 dark:ring-sidebar-primary/25 shadow-xs",
    itemActiveCollapsedBg:
      "bg-sidebar-primary/15 dark:bg-sidebar-primary/20 border-sidebar-primary/20",
    activePill: "bg-sidebar-primary shadow-[0_0_8px_color-mix(in_srgb,var(--sidebar-primary)_40%,transparent)]",
  },
};
