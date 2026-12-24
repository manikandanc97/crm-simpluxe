import { NextResponse } from "next/server";

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;

  constructor(statusCode: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
        statusCode: error.statusCode,
        ...(error.code ? { code: error.code, error: error.code } : {}),
      },
      { status: error.statusCode }
    );
  }

  // Handle Prisma known request errors without leaking internals
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    const prismaCode = (error as { code: string }).code;
    if (prismaCode === "P2025") {
      return NextResponse.json(
        {
          success: false,
          message: "Record not found.",
          statusCode: 404,
        },
        { status: 404 }
      );
    }
    if (prismaCode === "P2002") {
      return NextResponse.json(
        {
          success: false,
          message: "A record with this unique value already exists.",
          statusCode: 409,
        },
        { status: 409 }
      );
    }
    if (prismaCode === "P2003") {
      return NextResponse.json(
        {
          success: false,
          message: "Referenced record is invalid or still in use.",
          statusCode: 409,
        },
        { status: 409 }
      );
    }
    if (
      prismaCode === "P1001" ||
      prismaCode === "P1002" ||
      prismaCode === "P1008" ||
      prismaCode === "P1017" ||
      prismaCode === "P2024"
    ) {
      console.error("[API Error] Database connectivity/timeout", { code: prismaCode });
      return NextResponse.json(
        {
          success: false,
          message: "Service temporarily unavailable. Please try again shortly.",
          statusCode: 503,
        },
        { status: 503 }
      );
    }
  }

  const safeSummary =
    error instanceof Error
      ? {
          name: error.name,
          code:
            "code" in error && typeof (error as { code?: unknown }).code === "string"
              ? (error as { code: string }).code
              : undefined,
          message: error.message.slice(0, 240),
        }
      : { type: typeof error };
  console.error("[API Error]", safeSummary);
  return NextResponse.json(
    {
      success: false,
      message: "Internal server error.",
      statusCode: 500,
    },
    { status: 500 }
  );
}
