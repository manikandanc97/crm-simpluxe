"use client";

import { useState, useEffect, useRef } from "react";
import ProtectedRoute from "@/features/auth/components/protected-route";
import { useAuth } from "@/features/auth/components/auth-provider";
import { SidebarProvider } from "@/features/dashboard/components/SidebarContext";
import DashboardShell from "@/features/dashboard/components/DashboardShell";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { GlobalModalManager } from "@/shared/components/GlobalModalManager";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useRealtimeNotifications } from "@/shared/hooks/use-realtime-notifications";

const DashboardCelebration = dynamic(
  () => import("@/shared/components/celebration/DashboardCelebration").then((mod) => mod.DashboardCelebration),
  { ssr: false }
);

const MfaChallengeModal = dynamic(
  () => import("@/features/auth/components/MfaChallengeModal").then((mod) => mod.MfaChallengeModal),
  { ssr: false }
);

const AutoBackupRunner = dynamic(
  () => import("@/features/settings/components/AutoBackupRunner").then((mod) => mod.AutoBackupRunner),
  { ssr: false }
);

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [showMfaModal, setShowMfaModal] = useState(false);
  const queryClient = useQueryClient();
  const { isAuthenticated, isInitializing, user } = useAuth();
  const lastCheckedUserIdRef = useRef<string | null>(null);

  // Active Supabase Realtime subscription for live notifications across the dashboard
  useRealtimeNotifications();

  useEffect(() => {
    // 1. Listen for global AAL2_REQUIRED events triggered by API calls
    const handleAal2Required = () => {
      setShowMfaModal(true);
    };

    window.addEventListener("simpluxe:aal2-required", handleAal2Required);

    return () => {
      window.removeEventListener("simpluxe:aal2-required", handleAal2Required);
    };
  }, []);

  useEffect(() => {
    // 2. Proactive check: Defer until auth hydration completes so it does not
    // compete with initial /api/auth/me startup; run once per authenticated user.
    if (isInitializing || !isAuthenticated || !user?.id) {
      if (!isAuthenticated || !user?.id) {
        lastCheckedUserIdRef.current = null;
      }
      return;
    }

    if (lastCheckedUserIdRef.current === user.id) {
      return;
    }
    lastCheckedUserIdRef.current = user.id;

    let cancelled = false;
    const checkAal = async () => {
      try {
        const supabase = createClient();
        const { data: aalData } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (
          !cancelled &&
          aalData &&
          aalData.currentLevel === "aal1" &&
          aalData.nextLevel === "aal2"
        ) {
          setShowMfaModal(true);
        }
      } catch {
        // Ignore check errors
      }
    };

    void checkAal();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isInitializing, user?.id]);

  return (
    <ProtectedRoute>
      <TooltipProvider>
        <SidebarProvider>
          <DashboardShell>
            {children}
          </DashboardShell>
          <DashboardCelebration />
          <GlobalModalManager />
          <AutoBackupRunner />
          {showMfaModal && (
            <MfaChallengeModal
              open={showMfaModal}
              onOpenChange={setShowMfaModal}
              onSuccess={() => {
                queryClient.invalidateQueries();
              }}
            />
          )}
        </SidebarProvider>
      </TooltipProvider>
    </ProtectedRoute>
  );
}











