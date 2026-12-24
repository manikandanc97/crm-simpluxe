import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { attachmentLink, uploadAttachmentFile } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function persistAttachment(
  tenantId: string,
  leadId: string,
  userId: string,
  data: {
    fileName: string;
    fileUrl: string;
    fileSize: number;
    fileType: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findFirst({
      where: { id: leadId, tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!lead) {
      throw new ApiError(404, "Lead not found.");
    }

    const attachment = await tx.attachment.create({
      data: {
        tenantId,
        leadId,
        userId,
        fileName: data.fileName,
        fileUrl: data.fileUrl,
        fileSize: data.fileSize,
        fileType: data.fileType,
      },
      include: {
        user: { select: { name: true, email: true, id: true } },
      },
    });

    await tx.timelineEvent.create({
      data: {
        tenantId,
        leadId,
        action: "Attachment Added",
        description: `Uploaded ${data.fileName}`,
        userId,
      },
    });

    return attachment;
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: leadId } = await context.params;

    const [lead, attachments] = await Promise.all([
      prisma.lead.findFirst({
        where: { id: leadId, tenantId: ctx.tenantId, deletedAt: null },
        select: { id: true },
      }),
      prisma.attachment.findMany({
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

    const downloads = attachments.map((attachment) => ({
      ...attachment,
      fileUrl: attachmentLink(attachment.fileUrl, leadId, attachment.id),
    }));
    return NextResponse.json({
      success: true,
      data: downloads,
    }, { headers: { "Cache-Control": "private, no-store" } });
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
    if (!/^[a-zA-Z0-9_-]+$/.test(leadId)) {
      throw new ApiError(400, "Invalid lead identifier.");
    }
    const targetLead = await prisma.lead.findFirst({
      where: { id: leadId, tenantId: ctx.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!targetLead) {
      throw new ApiError(404, "Lead not found.");
    }
    const contentType = request.headers.get("content-type") || "";

    // 1. Multipart form-data upload
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const fileEntry = formData.get("file");
      if (!fileEntry || typeof fileEntry === "string") {
        throw new ApiError(400, "No attachment file was provided.");
      }

      const arrayBuffer = await fileEntry.arrayBuffer();
      const fileBuffer = Buffer.from(arrayBuffer);
      const filename = fileEntry.name || "attachment";
      const fileType = fileEntry.type || "application/octet-stream";

      const uploaded = await uploadAttachmentFile(
        ctx.tenantId,
        `leads/${leadId}`,
        fileBuffer,
        filename,
        fileType
      );

      const attachment = await persistAttachment(
        ctx.tenantId,
        leadId,
        ctx.user.id,
        {
          fileName: uploaded.fileName,
          fileUrl: uploaded.storageUrl,
          fileSize: uploaded.fileSize,
          fileType: uploaded.fileType,
        }
      );

      return NextResponse.json({
        success: true,
        data: { ...attachment, fileUrl: attachmentLink(attachment.fileUrl, leadId, attachment.id) },
      });
    }

    // 2. JSON payload (base64 fileData or pre-uploaded URL metadata)
    const body = (await request.json().catch(() => ({}))) as {
      fileData?: string;
      fileName?: string;
      fileType?: string;
      fileUrl?: string;
      fileSize?: number;
      url?: string;
    };

    if (body?.fileData && typeof body.fileData === "string") {
      const base64Data = body.fileData.includes(";base64,")
        ? body.fileData.split(";base64,")[1]
        : body.fileData;
      const fileBuffer = Buffer.from(base64Data, "base64");
      const filename = body.fileName || "attachment";
      const fileType = body.fileType || "application/octet-stream";

      const uploaded = await uploadAttachmentFile(
        ctx.tenantId,
        `leads/${leadId}`,
        fileBuffer,
        filename,
        fileType
      );

      const attachment = await persistAttachment(
        ctx.tenantId,
        leadId,
        ctx.user.id,
        {
          fileName: uploaded.fileName,
          fileUrl: uploaded.storageUrl,
          fileSize: uploaded.fileSize,
          fileType: uploaded.fileType,
        }
      );

      return NextResponse.json({
        success: true,
        data: { ...attachment, fileUrl: attachmentLink(attachment.fileUrl, leadId, attachment.id) },
      });
    }

    const externalUrl = body?.fileUrl || body?.url || "";
    if (!URL.canParse(externalUrl) || !["https:", "http:"].includes(new URL(externalUrl).protocol) ||
        new URL(externalUrl).pathname.startsWith("/storage/v1/object/")) {
      throw new ApiError(400, "Use an external HTTP link or upload the attachment through the CRM.");
    }
    const attachment = await persistAttachment(
      ctx.tenantId,
      leadId,
      ctx.user.id,
      {
        fileName: body?.fileName || "attachment",
        fileUrl: externalUrl,
        fileSize: body?.fileSize ?? 0,
        fileType: body?.fileType || "application/octet-stream",
      }
    );

    return NextResponse.json({
      success: true,
      data: attachment,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
