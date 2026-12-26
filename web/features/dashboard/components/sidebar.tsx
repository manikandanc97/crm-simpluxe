"use client";

import React, { useMemo } from "react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useWorkspace } from "@/shared/hooks/use-settings";
import {
  CORE_NAVIGATION_GROUPS,
  isRouteAllowed,
  normalizeRole,
  roleRouteConfig,
} from "@/shared/lib/auth/rbac";
import { BaseSidebar, BaseSidebarContent } from "@/shared/components/sidebar/BaseSidebar";
import { SimpluxeIcon } from "@/shared/ui/logo";
import { useSidebar } from "./SidebarContext";

export function useRbacNavigationGroups() {
  const { user } = useAuth();
  return useMemo(() => {
    if (!user) return CORE_NAVIGATION_GROUPS;
    const roleKey = normalizeRole(user.role);
    const allowedRoutes = roleRouteConfig[roleKey] ?? [];
    if (allowedRoutes.includes("*")) return CORE_NAVIGATION_GROUPS;
    return CORE_NAVIGATION_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => isRouteAllowed(item.href, allowedRoutes)),
    })).filter((group) => group.items.length > 0);
  }, [user]);
}

function useSidebarHeader() {
  const { user } = useAuth();
  const { data: workspace } = useWorkspace();

  const savedName = workspace?.name || user?.companyName || "Simpluxe CRM";
  const companyName = /^(crm\.simpluxe|simpluxecrm)$/i.test(savedName.trim())
    ? "Simpluxe CRM"
    : savedName;
  const companyLogo = workspace?.logo ?? user?.companyLogo;

  const logoElement = companyLogo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={companyLogo}
      alt={companyName}
      className="w-full h-full object-cover rounded-lg"
    />
  ) : (
    <SimpluxeIcon pixelSize={18} />
  );

  return {
    title: companyName,
    logo: logoElement,
  };
}

export function SidebarContent({ isMobile = false }: { isMobile?: boolean }) {
  const header = useSidebarHeader();
  const groups = useRbacNavigationGroups();

  return (
    <BaseSidebarContent
      groups={groups}
      header={header}
      isMobile={isMobile}
      variant="primary"
      activeLayoutIdPrefix="crm"
    />
  );
}

export default function Sidebar() {
  const header = useSidebarHeader();
  const groups = useRbacNavigationGroups();
  const { isCollapsed, toggleSidebar } = useSidebar();

  return (
    <BaseSidebar
      groups={groups}
      header={header}
      isCollapsed={isCollapsed}
      onToggleCollapse={toggleSidebar}
      variant="primary"
      activeLayoutIdPrefix="crm"
    />
  );
}
