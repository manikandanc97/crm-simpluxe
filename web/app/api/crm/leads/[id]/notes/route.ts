import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField, encryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: leadId } = await context.params;

    const [lead, notes] = await Promise.all([
      prisma.lead.findFirst({
        where: { id: leadId, tenantId: ctx.tenantId, deletedAt: null },
        select: { id: true },
      }),
      prisma.note.findMany({
        where: { tenantId: ctx.tenantId, leadId },
        include: {
          user: { select: { name: true, email: true, id: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    ]);
    if (!lead) {
      throw new ApiError(404, "Lead not found.");
    }

    return NextResponse.json({
      success: true,
      data: notes.map((n) => ({
        ...n,
        message: decryptField(n.message) || "",
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: leadId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      content?: string;
      message?: string;
    };

    const text = (body.content ?? body.message ?? "").trim();
    if (!text) {
      throw new ApiError(400, "Note content is required.");
    }

    const note = await prisma.$transaction(async (tx) => {
      const lead = await tx.lead.findFirst({
        where: { id: leadId, tenantId: ctx.tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!lead) {
        throw new ApiError(404, "Lead not found.");
      }

      const created = await tx.note.create({
        data: {
          tenantId: ctx.tenantId,
          leadId,
          userId: ctx.user.id,
          message: encryptField(text)!,
        },
        include: {
          user: { select: { name: true, email: true, id: true } },
        },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          leadId,
          action: "Note Added",
          description: "A new note was added",
          userId: ctx.user.id,
        },
      });

      return { ...created, message: decryptField(created.message) || "" };
    });

    return NextResponse.json({
      success: true,
      data: note,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
