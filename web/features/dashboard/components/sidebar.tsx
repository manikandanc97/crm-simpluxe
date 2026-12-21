"use client";

import React from "react";
import { useSidebar } from "@/features/dashboard/components/SidebarContext";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useWorkspace } from "@/shared/hooks/use-settings";
import { CORE_NAVIGATION_GROUPS } from "@/shared/lib/auth/rbac";
import { BaseSidebar, BaseSidebarContent } from "@/shared/components/sidebar/BaseSidebar";
import { ClixProIcon } from "@/shared/ui/logo";

export function SidebarContent({ isMobile = false }: { isMobile?: boolean }) {
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { user } = useAuth();
  const { data: workspace } = useWorkspace();

  const companyName = workspace?.name || user?.companyName || "crm.simpluxe Workspace";
  const companyLogo = workspace?.logo ?? user?.companyLogo;

  const logoElement = companyLogo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={companyLogo}
      alt={companyName}
      className="w-full h-full object-cover rounded-xl"
    />
  ) : (
    <ClixProIcon pixelSize={isMobile ? 24 : 22} />
  );

  return (
    <BaseSidebarContent
      groups={CORE_NAVIGATION_GROUPS}
      header={{
        title: companyName,
        subtitle: "Workspace",
        logo: logoElement,
        collapsedTag: "CRM",
      }}
      isMobile={isMobile}
      isCollapsed={isCollapsed}
      onToggleCollapse={toggleSidebar}
      variant="primary"
      activeLayoutIdPrefix="crm"
    />
  );
}

export default function Sidebar() {
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { user } = useAuth();
  const { data: workspace } = useWorkspace();

  const companyName = workspace?.name || user?.companyName || "crm.simpluxe Workspace";
  const companyLogo = workspace?.logo ?? user?.companyLogo;

  const logoElement = companyLogo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={companyLogo}
      alt={companyName}
      className="w-full h-full object-cover rounded-xl"
    />
  ) : (
    <ClixProIcon pixelSize={22} />
  );

  return (
    <BaseSidebar
      groups={CORE_NAVIGATION_GROUPS}
      header={{
        title: companyName,
        subtitle: "Workspace",
        logo: logoElement,
        collapsedTag: "CRM",
      }}
      isCollapsed={isCollapsed}
      onToggleCollapse={toggleSidebar}
      variant="primary"
      activeLayoutIdPrefix="crm"
    />
  );
}
