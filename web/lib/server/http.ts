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
  }

  console.error("[API Error]", error);
  return NextResponse.json(
    {
      success: false,
      message: "Internal server error.",
      statusCode: 500,
    },
    { status: 500 }
  );
}
