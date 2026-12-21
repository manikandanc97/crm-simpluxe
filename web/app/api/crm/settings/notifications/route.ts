import type { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_NOTIFICATION_PREFS = {
  emailAlerts: true,
  inAppAlerts: true,
  soundEnabled: true,
  browserPush: false,
  leadAssignment: true,
  dealUpdates: true,
  taskReminders: true,
  aiBriefing: true,
  invoiceAlerts: true,
  meetingAlerts: true,
  weeklyDigest: true,
  securityAlerts: true,
};

function formatNotificationSettings(saved: unknown) {
  const savedObj =
    saved && typeof saved === "object" && !Array.isArray(saved)
      ? (saved as Record<string, boolean>)
      : {};
  const prefs = { ...DEFAULT_NOTIFICATION_PREFS, ...savedObj };

  return {
    ...prefs,
    channels: [
      { id: "emailAlerts", name: "Email Notifications", enabled: prefs.emailAlerts },
      { id: "inAppAlerts", name: "In-App Banner Alerts", enabled: prefs.inAppAlerts },
      { id: "soundEnabled", name: "Notification Sound Chime", enabled: prefs.soundEnabled },
      { id: "browserPush", name: "Desktop Push Notifications", enabled: prefs.browserPush },
    ],
    categories: [
      {
        id: "activity",
        title: "Activity & Event Alerts",
        notifications: [
          {
            id: "leadAssignment",
            title: "Lead Assignments & Imports",
            description: "Alert immediately when a new lead is assigned to you or imported.",
            critical: false,
            enabled: prefs.leadAssignment,
          },
          {
            id: "dealUpdates",
            title: "Deal Stage Movements & Wins",
            description: "Notify when monitored deals change stage or are marked Won/Lost.",
            critical: false,
            enabled: prefs.dealUpdates,
          },
          {
            id: "taskReminders",
            title: "Task Reminders & Overdue Alerts",
            description: "Reminders 15 minutes before tasks and overdue escalation notices.",
            critical: false,
            enabled: prefs.taskReminders,
          },
          {
            id: "invoiceAlerts",
            title: "Quotations & Invoicing Updates",
            description: "Alerts on quotation approvals and invoice payment settlements.",
            critical: false,
            enabled: prefs.invoiceAlerts,
          },
          {
            id: "meetingAlerts",
            title: "Meeting & Calendar Reminders",
            description: "Notifications for upcoming team syncs and client demo reminders.",
            critical: false,
            enabled: prefs.meetingAlerts,
          },
          {
            id: "aiBriefing",
            title: "AI Daily Briefing & Insights",
            description: "Receive daily AI summaries of top priorities and actionable deals.",
            critical: false,
            enabled: prefs.aiBriefing,
          },
          {
            id: "securityAlerts",
            title: "Security & Login Alerts",
            description:
              "Instant notifications for new logins, password changes, and MFA events.",
            critical: true,
            enabled: prefs.securityAlerts,
          },
        ],
      },
    ],
  };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const user = await prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: { notificationPrefs: true },
    });

    return NextResponse.json({
      success: true,
      data: formatNotificationSettings(user?.notificationPrefs),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const user = await prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: { notificationPrefs: true },
    });

    const current =
      user?.notificationPrefs &&
      typeof user.notificationPrefs === "object" &&
      !Array.isArray(user.notificationPrefs)
        ? (user.notificationPrefs as Record<string, unknown>)
        : {};

    const updatedPrefs = { ...current, ...body } as Prisma.InputJsonValue;

    await prisma.user.update({
      where: { id: ctx.user.id },
      data: { notificationPrefs: updatedPrefs },
    });

    return NextResponse.json({
      success: true,
      data: formatNotificationSettings(updatedPrefs),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
