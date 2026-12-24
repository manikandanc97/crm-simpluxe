import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { resolveAttachmentDownload } from "@/lib/server/storage";

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: {
  params: Promise<{ id: string; attachmentId: string }>;
}) {
  try {
    const { tenantId } = await requireAuthContext(request);
    const { id: leadId, attachmentId } = await params;
    const record = await prisma.attachment.findFirst({
      where: { id: attachmentId, tenantId, leadId, lead: { tenantId, deletedAt: null } },
      select: { fileUrl: true },
    });
    if (!record) throw new ApiError(404, "Attachment not found.");
    const url = await resolveAttachmentDownload(record.fileUrl, tenantId, leadId);
    return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
