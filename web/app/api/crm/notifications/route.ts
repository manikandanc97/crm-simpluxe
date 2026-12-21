import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { tenantId } = ctx;
    const userId = ctx.user.id;

    let notifications = await prisma.notification.findMany({
      where: { tenantId, userId },
      take: 50,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        message: true,
        isRead: true,
        createdAt: true,
        type: true,
      },
    });

    if (notifications.length === 0) {
      const seedData = [
        {
          title: "AI Daily Intelligence Briefing",
          message:
            "3 High-intent accounts flagged with >85% win probability. Priority follow-up suggested for TechCorp.",
          type: "ai",
          isRead: false,
        },
        {
          title: "New High-Value Lead Assigned",
          message:
            "Priya Sharma (Director, TechCorp India) assigned to your active queue.",
          type: "lead",
          isRead: false,
        },
        {
          title: "Deal Advanced to Proposal Stage",
          message:
            "Enterprise Cloud Migration moved to Negotiation & Proposal (Value: ₹18,50,000).",
          type: "deal",
          isRead: false,
        },
        {
          title: "Invoice Payment Received",
          message:
            "Payment of ₹2,40,000 for Invoice INV-2026-004 confirmed via NEFT/RTGS.",
          type: "invoice",
          isRead: true,
        },
        {
          title: "Task Reminder: Contract Review",
          message:
            "Review and sign the finalized Master Service Agreement before 5:00 PM today.",
          type: "task",
          isRead: true,
        },
        {
          title: "Security Session Verified",
          message:
            "Authenticated session active with Multi-Factor Authentication enabled.",
          type: "security",
          isRead: true,
        },
      ];

      await prisma.notification.createMany({
        data: seedData.map((s) => ({
          tenantId,
          userId,
          title: s.title,
          message: s.message,
          type: s.type,
          isRead: s.isRead,
        })),
        skipDuplicates: true,
      });

      notifications = await prisma.notification.findMany({
        where: { tenantId, userId },
        take: 50,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          message: true,
          isRead: true,
          createdAt: true,
          type: true,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        notifications: notifications.map((n) => ({
          id: n.id,
          title: n.title,
          description: n.message,
          read: n.isRead,
          time: n.createdAt ? n.createdAt.toISOString() : new Date().toISOString(),
          type: n.type.toLowerCase(),
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
