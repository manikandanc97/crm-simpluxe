"use client";

import React from "react";
import Sidebar from "@/features/dashboard/components/sidebar";
import Topbar from "@/features/dashboard/components/topbar";
import { useSidebar } from "@/features/dashboard/components/SidebarContext";
import { MobileBottomNav } from "@/features/dashboard/components/MobileBottomNav";

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isCollapsed } = useSidebar();

  return (
    <div className="flex h-screen h-dvh bg-background overflow-hidden relative">
      {/* Desktop Sidebar — fixed, flush to viewport edge */}
      <Sidebar />

      {/* Main Content Column — offset by exact sidebar width via pure CSS to avoid CLS */}
      <div
        className={`flex flex-col flex-1 min-w-0 h-full w-full transition-[padding-left] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)] pl-0 ${
          isCollapsed ? "md:pl-[72px]" : "md:pl-64"
        }`}
      >
        <div className="shrink-0">
          <Topbar />
        </div>

        {/* Scrollable page content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 flex flex-col kanban-board-scroll">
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












