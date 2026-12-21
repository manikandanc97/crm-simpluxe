import { NextResponse, type NextRequest } from "next/server";
import {
  generateRandomRecoveryCode,
  hashRecoveryCode,
} from "@/lib/server/auth/mfa";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const userId = ctx.user.id;

    const plaintextCodes: string[] = [];
    const hashedEntries: { userId: string; codeHash: string }[] = [];

    for (let i = 0; i < 10; i++) {
      const code = generateRandomRecoveryCode();
      plaintextCodes.push(code);
      hashedEntries.push({
        userId,
        codeHash: hashRecoveryCode(code),
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.mfaRecoveryCode.deleteMany({
        where: { userId },
      });
      await tx.mfaRecoveryCode.createMany({
        data: hashedEntries,
      });
    });

    return NextResponse.json({
      success: true,
      data: {
        recoveryCodes: plaintextCodes,
        count: plaintextCodes.length,
        warning:
          "Store these recovery codes in a secure location. They will not be displayed again.",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
