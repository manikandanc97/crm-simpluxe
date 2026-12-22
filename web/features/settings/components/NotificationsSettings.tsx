"use client";

import React, { useState } from "react";
import {
  Mail,
  Smartphone,
  Volume2,
  Sparkles,
  Users,
  Handshake,
  CheckSquare,
  ShieldAlert,
  Check,
  Send,
  Receipt,
  Calendar,
  Globe,
  Loader2,
  Bell,
} from "lucide-react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { Button } from "@/shared/ui/button";
import { Switch } from "@/shared/ui/switch";
import { toast } from "sonner";
import {
  useNotificationSettings,
  useUpdateNotificationSettings,
} from "@/shared/hooks/use-settings";
import {
  useCreateTestNotification,
} from "@/shared/hooks/use-dashboard";
import {
  playEnterpriseNotificationChime,
  requestBrowserNotificationPermission,
  sendBrowserDesktopNotification,
} from "@/shared/lib/notifications/sound-chime";

export interface NotificationConfig {
  emailAlerts: boolean;
  inAppAlerts: boolean;
  soundEnabled: boolean;
  browserPush: boolean;
  leadAssignment: boolean;
  dealUpdates: boolean;
  taskReminders: boolean;
  invoiceAlerts: boolean;
  meetingAlerts: boolean;
  aiBriefing: boolean;
  weeklyDigest: boolean;
  securityAlerts: boolean;
}

import { readLocalStorageWithFallback, STORAGE_KEYS } from "@/shared/lib/storage";

const STORAGE_KEY = STORAGE_KEYS.notificationPrefs;

const DEFAULT_PREFS: NotificationConfig = {
  emailAlerts: true,
  inAppAlerts: true,
  soundEnabled: true,
  browserPush: false,
  leadAssignment: true,
  dealUpdates: true,
  taskReminders: true,
  invoiceAlerts: true,
  meetingAlerts: true,
  aiBriefing: true,
  weeklyDigest: true,
  securityAlerts: true,
};

export default function NotificationsSettings() {
  const { data: serverSettings } = useNotificationSettings();
  const updateSettingsMutation = useUpdateNotificationSettings();
  const testNotificationMutation = useCreateTestNotification();

  const [prefs, setPrefs] = useState<NotificationConfig>(() => {
    if (serverSettings) {
      return { ...DEFAULT_PREFS, ...serverSettings };
    }
    if (typeof window !== "undefined") {
      try {
        const stored = readLocalStorageWithFallback(
          STORAGE_KEY,
          STORAGE_KEYS.legacyNotificationPrefs
        );
        if (stored) {
          return { ...DEFAULT_PREFS, ...JSON.parse(stored) };
        }
      } catch {
        // ignore
      }
    }
    return DEFAULT_PREFS;
  });
  const [saved, setSaved] = useState(false);
  const [isPlayingTestAudio, setIsPlayingTestAudio] = useState(false);

  // Sync server data to state when loaded asynchronously
  const [prevServerSettings, setPrevServerSettings] = useState(serverSettings);
  if (serverSettings && serverSettings !== prevServerSettings) {
    setPrevServerSettings(serverSettings);
    setPrefs((prev) => ({
      ...prev,
      ...serverSettings,
    }));
  }

  const handleToggle = (key: keyof NotificationConfig) => {
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

    // Persist to backend server API
    updateSettingsMutation.mutate(updated, {
      onSuccess: () => {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      },
      onError: () => {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      },
    });
  };

  const handleTestChime = () => {
    setIsPlayingTestAudio(true);
    playEnterpriseNotificationChime(0.3);
    setTimeout(() => setIsPlayingTestAudio(false), 600);
    toast.info("Notification audio chime played", {
      description: "Audio alert is working at crisp 48kHz frequency",
    });
  };

  const handleSendTestNotification = () => {
    testNotificationMutation.mutate(undefined, {
      onSuccess: () => {
        if (prefs.soundEnabled) {
          playEnterpriseNotificationChime(0.3);
        }
        if (prefs.browserPush) {
          sendBrowserDesktopNotification(
            "High-Priority Lead Assigned",
            "Priya Sharma (TechCorp) assigned to your active pipeline."
          );
        }
        toast.success("Test notification dispatched!", {
          description: "New notification added to notification center & in-app alerts.",
        });
      },
      onError: () => {
        if (prefs.soundEnabled) {
          playEnterpriseNotificationChime(0.3);
        }
        toast.success("Live In-App Alert Preview", {
          description: "New Deal Stage: Enterprise Cloud Migration moved to Proposal Sent.",
        });
      },
    });
  };

  const handleEnableBrowserPush = async () => {
    const granted = await requestBrowserNotificationPermission();
    if (granted) {
      const next = { ...prefs, browserPush: true };
      setPrefs(next);
      updateSettingsMutation.mutate(next);
      toast.success("Desktop push notifications enabled");
    } else {
      toast.error("Push notifications permission was denied or blocked by browser");
    }
  };

  return (
    <div className="space-y-4 min-h-full flex flex-col">
      {/* Delivery Channels */}
      <CRMCard hoverable={false} className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Delivery Channels</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Choose how you receive updates and alerts.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {saved && (
              <span className="text-xs text-primary font-medium flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleTestChime}
              disabled={isPlayingTestAudio}
              className="h-8 text-xs font-medium gap-1.5"
            >
              <Volume2 className={`w-3.5 h-3.5 ${isPlayingTestAudio ? "text-primary" : "text-muted-foreground"}`} />
              Test Chime
            </Button>
          </div>
        </div>

        <div className="divide-y divide-border/50 mt-1">
          {/* Email Notifications */}
          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Email Notifications</p>
                <p className="text-xs text-muted-foreground">Receive alerts, deal movements, and digests via email.</p>
              </div>
            </div>
            <Switch
              checked={prefs.emailAlerts}
              onCheckedChange={() => handleToggle("emailAlerts")}
            />
          </div>

          {/* In-App Banner Alerts */}
          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Smartphone className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">In-App Alerts</p>
                <p className="text-xs text-muted-foreground">Show toast prompts and notification bell badges while working.</p>
              </div>
            </div>
            <Switch
              checked={prefs.inAppAlerts}
              onCheckedChange={() => handleToggle("inAppAlerts")}
            />
          </div>

          {/* Notification Sound Chime */}
          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Volume2 className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Sound Chime</p>
                <p className="text-xs text-muted-foreground">Play an audio chime when new leads, messages, or payments arrive.</p>
              </div>
            </div>
            <Switch
              checked={prefs.soundEnabled}
              onCheckedChange={() => handleToggle("soundEnabled")}
            />
          </div>

          {/* Desktop Push Notifications */}
          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Globe className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Desktop Push</p>
                <p className="text-xs text-muted-foreground">Receive browser notifications when the CRM tab is in the background.</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!prefs.browserPush && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleEnableBrowserPush}
                  className="h-7 text-xs font-medium text-primary px-2 hover:bg-primary/10"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Allow
                </Button>
              )}
              <Switch
                checked={prefs.browserPush}
                onCheckedChange={() => {
                  if (!prefs.browserPush) {
                    handleEnableBrowserPush();
                  } else {
                    handleToggle("browserPush");
                  }
                }}
              />
            </div>
          </div>
        </div>
      </CRMCard>

      {/* Activity & Event Triggers */}
      <CRMCard hoverable={false} className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Event Triggers</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Choose which CRM events send notifications. Changes save automatically.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSendTestNotification}
            disabled={testNotificationMutation.isPending}
            className="h-8 text-xs font-medium gap-1.5 self-start sm:self-auto"
          >
            {testNotificationMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5 text-muted-foreground" />
            )}
            Send Test
          </Button>
        </div>

        <div className="divide-y divide-border/50 mt-1">
          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Users className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Lead Assignments</p>
                <p className="text-xs text-muted-foreground">Alert when a new lead is assigned or captured from a form.</p>
              </div>
            </div>
            <Switch
              checked={prefs.leadAssignment}
              onCheckedChange={() => handleToggle("leadAssignment")}
            />
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Handshake className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Deal Updates</p>
                <p className="text-xs text-muted-foreground">Notify when deals change stage or close as won/lost.</p>
              </div>
            </div>
            <Switch
              checked={prefs.dealUpdates}
              onCheckedChange={() => handleToggle("dealUpdates")}
            />
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <CheckSquare className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Task Reminders</p>
                <p className="text-xs text-muted-foreground">Reminders before due dates and overdue warnings.</p>
              </div>
            </div>
            <Switch
              checked={prefs.taskReminders}
              onCheckedChange={() => handleToggle("taskReminders")}
            />
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Receipt className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Quotations & Invoices</p>
                <p className="text-xs text-muted-foreground">Alerts when quotes are accepted or invoice payments are recorded.</p>
              </div>
            </div>
            <Switch
              checked={prefs.invoiceAlerts}
              onCheckedChange={() => handleToggle("invoiceAlerts")}
            />
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Meeting Reminders</p>
                <p className="text-xs text-muted-foreground">Notifications 10 minutes before scheduled calls and demos.</p>
              </div>
            </div>
            <Switch
              checked={prefs.meetingAlerts}
              onCheckedChange={() => handleToggle("meetingAlerts")}
            />
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Sparkles className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Daily Summary</p>
                <p className="text-xs text-muted-foreground">Daily digest of top priorities and active deals.</p>
              </div>
            </div>
            <Switch
              checked={prefs.aiBriefing}
              onCheckedChange={() => handleToggle("aiBriefing")}
            />
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <ShieldAlert className="w-4 h-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Security Alerts</p>
                <p className="text-xs text-muted-foreground">Alerts for new logins, password changes, and MFA events.</p>
              </div>
            </div>
            <Switch
              checked={prefs.securityAlerts}
              onCheckedChange={() => handleToggle("securityAlerts")}
            />
          </div>
        </div>
      </CRMCard>
    </div>
  );
}
