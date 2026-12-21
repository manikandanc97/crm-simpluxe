import { NextResponse, type NextRequest } from "next/server";
import { hashRecoveryCode } from "@/lib/server/auth/mfa";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as { code?: string };
    const rawCode = body?.code;

    if (!rawCode || typeof rawCode !== "string") {
      throw new ApiError(400, "Recovery code is required.");
    }

    const codeHash = hashRecoveryCode(rawCode);

    const matchingCode = await prisma.mfaRecoveryCode.findFirst({
      where: {
        userId: ctx.user.id,
        codeHash,
        used: false,
      },
    });

    if (!matchingCode) {
      throw new ApiError(400, "Invalid or already used recovery code.");
    }

    await prisma.mfaRecoveryCode.update({
      where: { id: matchingCode.id },
      data: {
        used: true,
        usedAt: new Date(),
      },
    });

    const remaining = await prisma.mfaRecoveryCode.count({
      where: { userId: ctx.user.id, used: false },
    });

    return NextResponse.json({
      success: true,
      data: {
        success: true,
        message: "Recovery code verified successfully",
        remainingRecoveryCodes: remaining,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
