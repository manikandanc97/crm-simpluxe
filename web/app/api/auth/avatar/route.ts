import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { parseImageUploadFromRequest, uploadPublicImage } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { buffer } = await parseImageUploadFromRequest(request);
    const storageUrl = await uploadPublicImage(`avatars/${ctx.user.id}/avatar`, buffer);

    const updated = await prisma.user.update({
      where: { id: ctx.user.id },
      data: { avatar: storageUrl },
    });

    return NextResponse.json({
      success: true,
      data: {
        success: true,
        avatar: updated.avatar,
        user: updated,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
