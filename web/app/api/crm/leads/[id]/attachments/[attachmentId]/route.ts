import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: leadId, attachmentId } = await context.params;

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, tenantId: ctx.tenantId, leadId },
      select: { id: true },
    });
    if (!attachment) {
      throw new ApiError(404, "Attachment not found.");
    }

    await prisma.attachment.delete({
      where: { id: attachmentId },
    });

    return NextResponse.json({
      success: true,
      data: { success: true, id: attachmentId },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
