"use client";

import React from "react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useWorkspace } from "@/shared/hooks/use-settings";
import { CORE_NAVIGATION_GROUPS } from "@/shared/lib/auth/rbac";
import { BaseSidebar, BaseSidebarContent } from "@/shared/components/sidebar/BaseSidebar";
import { SimpluxeIcon } from "@/shared/ui/logo";
import { useSidebar } from "./SidebarContext";

function useSidebarHeader() {
  const { user } = useAuth();
  const { data: workspace } = useWorkspace();

  const companyName = workspace?.name || user?.companyName || "simpluxeCRM";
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

  return (
    <BaseSidebarContent
      groups={CORE_NAVIGATION_GROUPS}
      header={header}
      isMobile={isMobile}
      variant="primary"
      activeLayoutIdPrefix="crm"
    />
  );
}

export default function Sidebar() {
  const header = useSidebarHeader();
  const { isCollapsed, toggleSidebar } = useSidebar();

  return (
    <BaseSidebar
      groups={CORE_NAVIGATION_GROUPS}
      header={header}
      isCollapsed={isCollapsed}
      onToggleCollapse={toggleSidebar}
      variant="primary"
      activeLayoutIdPrefix="crm"
    />
  );
}
