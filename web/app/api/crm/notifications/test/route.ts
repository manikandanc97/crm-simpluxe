import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const sampleTitles = [
      {
        title: "New Deal Stage Update",
        message:
          "Apex Software signed off on the technical assessment. Stage updated to Proposal.",
        type: "deal",
      },
      {
        title: "AI Recommendation Triggered",
        message:
          "AI recommends scheduling a discovery follow-up with Rajesh Kumar based on recent email engagement.",
        type: "ai",
      },
      {
        title: "Task Due Reminder",
        message:
          "Upcoming scheduled demonstration with Global Corp starts in 15 minutes.",
        type: "task",
      },
    ];

    const sample = sampleTitles[Math.floor(Math.random() * sampleTitles.length)];

    const created = await prisma.notification.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        title: sample.title,
        message: sample.message,
        type: sample.type,
        isRead: false,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        id: created.id,
        title: created.title,
        description: created.message,
        read: created.isRead,
        time: created.createdAt.toISOString(),
        type: created.type.toLowerCase(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
