"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion } from "framer-motion";
import { AuthProvider } from "@/features/auth/components/auth-provider";
import { Toaster } from "@/shared/ui/sonner";

const loadMotionFeatures = () =>
  import("framer-motion").then((mod) => mod.domMax);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 2 * 60 * 1000,   // 2 minutes — reduces unnecessary refetches
            gcTime: 10 * 60 * 1000,     // 10 minutes — keeps cache alive during navigation
            refetchOnWindowFocus: false, // Avoid noise-driven refetches
            retry: 1,                   // Don't hammer failing endpoints
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LazyMotion features={loadMotionFeatures}>
          {children}
          <Toaster
            position="top-right"
            closeButton
            visibleToasts={4}
            duration={3500}
          />
        </LazyMotion>
      </AuthProvider>
    </QueryClientProvider>
  );
}











