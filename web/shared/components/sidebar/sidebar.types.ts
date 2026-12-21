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
    logoBox: "bg-primary/[0.08] text-primary border-primary/15",
    logoBoxHover: "hover:bg-primary/[0.12]",
    collapsedLogoBox: "bg-primary/[0.08] hover:bg-primary/[0.12]",
    collapsedTag: "text-primary",
    badge: "bg-primary/10 text-primary",
    toggleBtn: "hover:bg-muted text-muted-foreground hover:text-foreground",
    itemActiveText: "text-primary",
    itemActiveBg: "bg-primary/[0.08]",
    itemActiveCollapsedBg: "bg-primary/[0.08]",
    activePill: "bg-primary",
  },
  primary: {
    logoBox: "bg-primary/[0.08] text-primary border-primary/15",
    logoBoxHover: "hover:bg-primary/[0.12]",
    collapsedLogoBox: "bg-primary/[0.08] hover:bg-primary/[0.12]",
    collapsedTag: "text-primary",
    badge: "bg-primary/10 text-primary",
    toggleBtn: "hover:bg-muted text-muted-foreground hover:text-foreground",
    itemActiveText: "text-primary",
    itemActiveBg: "bg-primary/[0.08]",
    itemActiveCollapsedBg: "bg-primary/[0.08]",
    activePill: "bg-primary",
  },
};
