"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useNotificationSettings } from "@/shared/hooks/use-settings";
import client from "@/shared/lib/api/client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  playEnterpriseNotificationChime,
  sendBrowserDesktopNotification,
} from "@/shared/lib/notifications/sound-chime";
import { toast } from "sonner";

const REMINDER_CHECK_INTERVAL_MS = 120_000;
const REMINDER_LOCK_TTL_MS = 90_000;
const REMINDER_LOCK_KEY_PREFIX = "simpluxe:reminder-dispatch-lock:";

function tryAcquireReminderDispatchLock(tenantId: string, userId: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    const key = `${REMINDER_LOCK_KEY_PREFIX}${tenantId}:${userId}`;
    const now = Date.now();
    const raw = window.localStorage.getItem(key);
    const lastRun = raw ? Number(raw) : 0;
    if (Number.isFinite(lastRun) && now - lastRun < REMINDER_LOCK_TTL_MS) {
      return false;
    }
    window.localStorage.setItem(key, String(now));
    return true;
  } catch {
    return true;
  }
}

/**
 * Hook providing instant Supabase Realtime subscriptions for user notifications,
 * preference-aware delivery (sound chime, desktop push, in-app toast), and
 * periodic dispatching of due calendar & task reminders.
 */
export function useRealtimeNotifications() {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const { data: notificationSettings } = useNotificationSettings();
  const channelRef = useRef<RealtimeChannel | null>(null);
  const invalidateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefsRef = useRef(notificationSettings);

  useEffect(() => {
    prefsRef.current = notificationSettings;
  }, [notificationSettings]);

  // 1. Supabase Realtime subscription for instant Notification inserts
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      return;
    }

    const supabase = createClient();
    const channelName = `notifications-${user.id}`;

    // Prevent duplicate subscriptions on the same channel name
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    const scheduleNotificationsInvalidation = () => {
      if (invalidateTimerRef.current) {
        clearTimeout(invalidateTimerRef.current);
      }
      invalidateTimerRef.current = setTimeout(() => {
        invalidateTimerRef.current = null;
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }, 250);
    };

    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "Notification",
          filter: `userId=eq.${user.id}`,
        },
        (payload) => {
          // Coalesce burst notification events into a single query invalidation
          scheduleNotificationsInvalidation();

          if (payload.eventType === "INSERT" && payload.new) {
            const newNotif = payload.new as {
              id?: string;
              title?: string;
              message?: string;
              type?: string;
            };
            const prefs = prefsRef.current;

            // 1. Play subtle audio chime if enabled
            if (prefs?.soundEnabled !== false) {
              try {
                playEnterpriseNotificationChime(0.25);
              } catch {
                // Audio context may be restricted by browser policy before first interaction
              }
            }

            // 2. Dispatch desktop notification if enabled and granted
            if (prefs?.browserPush === true && newNotif.title) {
              sendBrowserDesktopNotification(
                newNotif.title,
                newNotif.message || "You have a new update in Simpluxe CRM",
                "/"
              );
            }

            // 3. Display reactive in-app toast notification if enabled
            if (prefs?.inAppAlerts !== false) {
              toast.info(newNotif.title || "New Notification", {
                description: newNotif.message,
                duration: 4500,
              });
            }
          }
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          // Channel connected
        }
      });

    channelRef.current = channel;

    return () => {
      if (invalidateTimerRef.current) {
        clearTimeout(invalidateTimerRef.current);
        invalidateTimerRef.current = null;
      }
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [isAuthenticated, user?.id, queryClient]);

  // 2. Periodic due-reminder dispatcher for calendar events and tasks
  useEffect(() => {
    if (!isAuthenticated || !user?.id || !user?.tenantId) {
      return;
    }

    let cancelled = false;
    let inFlight = false;

    const dispatchDueReminders = async () => {
      if (cancelled || inFlight) return;
      if (!tryAcquireReminderDispatchLock(user.tenantId!, user.id)) return;
      inFlight = true;
      try {
        const timeZone =
          typeof Intl !== "undefined"
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : "Asia/Kolkata";
        const res = await client.post("/crm/notifications/reminders/dispatch", {
          timeZone,
        });
        const dispatched = Number(res.data?.data?.dispatched ?? 0);
        if (dispatched > 0 && !cancelled) {
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
        }
      } catch {
        // Silent retry on next interval; avoid interrupting the user on transient errors
      } finally {
        inFlight = false;
      }
    };

    // Check shortly after mount/login, then every minute
    const initialTimer = setTimeout(() => {
      void dispatchDueReminders();
    }, 3_000);
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      void dispatchDueReminders();
    }, REMINDER_CHECK_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [isAuthenticated, user?.id, user?.tenantId, queryClient]);
}
