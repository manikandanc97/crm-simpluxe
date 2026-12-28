"use client";

import React from "react";
import Sidebar from "@/features/dashboard/components/sidebar";
import Topbar from "@/features/dashboard/components/topbar";
import { DemoModeBanner } from "@/features/dashboard/components/DemoModeBanner";
import { MobileBottomNav } from "@/features/dashboard/components/MobileBottomNav";
import { useSidebar } from "@/features/dashboard/components/SidebarContext";

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isCollapsed } = useSidebar();

  return (
    <div className="flex h-screen h-dvh bg-background overflow-hidden relative">
      {/* Desktop Sidebar — fixed, collapsible */}
      <Sidebar />

      {/* Main Content Column — offset by fixed sidebar width */}
      <div
        className={`flex flex-col flex-1 min-w-0 h-full w-full pl-0 transition-[padding] duration-200 ease-out ${
          isCollapsed ? "md:pl-17" : "md:pl-64"
        }`}
      >
        <div className="shrink-0">
          <DemoModeBanner />
          <Topbar />
        </div>

        {/* Scrollable page content — clears floating MobileBottomNav + safe area */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 flex flex-col pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0 kanban-board-scroll">
          <div
            className="w-full min-h-full shrink-0 flex flex-col animate-in fade-in-0 duration-200 ease-out motion-reduce:animate-none"
          >
            {children}
          </div>
        </main>
      </div>

      {/* Global Components */}
      <MobileBottomNav />
    </div>
  );
}












