import { NextResponse, type NextRequest } from "next/server";
import { toNumber } from "@/lib/server/crm/formatters";
import prisma from "@/lib/server/prisma";
import {
  checkVerifyRateLimit,
  hashVerificationToken,
  isValidVerificationTokenFormat,
  type IssuedDocumentSnapshot,
  verifySnapshotIntegrity,
} from "@/lib/server/security/document-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SECURITY_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";

  const rl = checkVerifyRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { valid: false, status: "RATE_LIMITED", message: "Too many verification attempts. Please try again later." },
      {
        status: 429,
        headers: {
          ...SECURITY_HEADERS,
          "Retry-After": String(rl.retryAfterSeconds),
        },
      }
    );
  }

  try {
    const { token } = await context.params;
    if (!token || !isValidVerificationTokenFormat(token)) {
      return NextResponse.json(
        { valid: false, status: "INVALID" },
        { status: 404, headers: SECURITY_HEADERS }
      );
    }

    const tokenHash = hashVerificationToken(token);

    // Query both Quotation and Invoice by unique SHA-256 verificationTokenHash
    const [quotation, invoice] = await Promise.all([
      prisma.quotation.findUnique({
        where: { verificationTokenHash: tokenHash },
        select: {
          id: true,
          tenantId: true,
          quoteNumber: true,
          status: true,
          amount: true,
          validTill: true,
          issuedAt: true,
          supersededAt: true,
          revisionNumber: true,
          deletedAt: true,
          issuedSnapshot: true,
          integrityHash: true,
          tenant: { select: { name: true, logo: true, currency: true } },
        },
      }),
      prisma.invoice.findUnique({
        where: { verificationTokenHash: tokenHash },
        select: {
          id: true,
          tenantId: true,
          invoiceNumber: true,
          status: true,
          totalAmount: true,
          amount: true,
          currency: true,
          issuedAt: true,
          cancelledAt: true,
          issuedSnapshot: true,
          integrityHash: true,
          tenant: { select: { name: true, logo: true, currency: true } },
        },
      }),
    ]);

    if (quotation) {
      if (quotation.deletedAt || quotation.status === "DRAFT") {
        return NextResponse.json(
          { valid: false, status: "INVALID" },
          { status: 404, headers: SECURITY_HEADERS }
        );
      }

      const integrityOk =
        !quotation.issuedSnapshot || !quotation.integrityHash
          ? true
          : verifySnapshotIntegrity(quotation.issuedSnapshot, quotation.integrityHash);

      if (!integrityOk) {
        await prisma.timelineEvent
          .create({
            data: {
              tenantId: quotation.tenantId,
              action: "INTEGRITY_CHECK_FAILED",
              description: `Public verification integrity check failed for quotation ${quotation.quoteNumber}.`,
            },
          })
          .catch(() => {});
        return NextResponse.json(
          { valid: false, status: "INVALID" },
          { status: 200, headers: SECURITY_HEADERS }
        );
      }

      const snapshot = quotation.issuedSnapshot as IssuedDocumentSnapshot | null;
      const isSuperseded = Boolean(quotation.supersededAt);
      const isCancelled = quotation.status === "REJECTED";
      const isExpired =
        quotation.status === "EXPIRED" ||
        (quotation.validTill !== null &&
          quotation.validTill < new Date() &&
          quotation.status !== "APPROVED");

      const verificationStatus = isSuperseded
        ? "SUPERSEDED"
        : isCancelled
          ? "CANCELLED"
          : isExpired
            ? "EXPIRED"
            : "VERIFIED";

      return NextResponse.json(
        {
          valid: verificationStatus === "VERIFIED",
          status: verificationStatus,
          documentType: "QUOTATION",
          documentNumber: snapshot?.documentNumber || quotation.quoteNumber,
          issuedAt: (snapshot?.issuedAt || quotation.issuedAt?.toISOString() || null),
          originalTotal: snapshot?.totalAmount ?? toNumber(quotation.amount),
          currency: snapshot?.currency || quotation.tenant?.currency || "INR",
          revisionNumber: snapshot?.revisionNumber ?? quotation.revisionNumber ?? 1,
          issuerName: quotation.tenant?.name || "Simpluxe",
          issuerLogo: quotation.tenant?.logo || null,
          integrityVerified: Boolean(quotation.integrityHash && integrityOk),
        },
        { status: 200, headers: SECURITY_HEADERS }
      );
    }

    if (invoice) {
      if (invoice.status === "DRAFT") {
        return NextResponse.json(
          { valid: false, status: "INVALID" },
          { status: 404, headers: SECURITY_HEADERS }
        );
      }

      const integrityOk =
        !invoice.issuedSnapshot || !invoice.integrityHash
          ? true
          : verifySnapshotIntegrity(invoice.issuedSnapshot, invoice.integrityHash);

      if (!integrityOk) {
        await prisma.timelineEvent
          .create({
            data: {
              tenantId: invoice.tenantId,
              invoiceId: invoice.id,
              action: "INTEGRITY_CHECK_FAILED",
              description: `Public verification integrity check failed for invoice ${invoice.invoiceNumber || invoice.id.slice(0, 8)}.`,
            },
          })
          .catch(() => {});
        return NextResponse.json(
          { valid: false, status: "INVALID" },
          { status: 200, headers: SECURITY_HEADERS }
        );
      }

      const snapshot = invoice.issuedSnapshot as IssuedDocumentSnapshot | null;
      const isCancelled =
        Boolean(invoice.cancelledAt) ||
        ["CANCELLED", "VOID", "REFUNDED"].includes(String(invoice.status).toUpperCase());

      const verificationStatus = isCancelled ? "CANCELLED" : "VERIFIED";

      return NextResponse.json(
        {
          valid: verificationStatus === "VERIFIED",
          status: verificationStatus,
          documentType: "INVOICE",
          documentNumber: snapshot?.documentNumber || invoice.invoiceNumber || invoice.id.slice(0, 8),
          issuedAt: snapshot?.issuedAt || invoice.issuedAt?.toISOString() || null,
          originalTotal:
            snapshot?.totalAmount ??
            (toNumber(invoice.totalAmount) || toNumber(invoice.amount)),
          currency: snapshot?.currency || invoice.currency || invoice.tenant?.currency || "INR",
          revisionNumber: 1,
          issuerName: invoice.tenant?.name || "Simpluxe",
          issuerLogo: invoice.tenant?.logo || null,
          integrityVerified: Boolean(invoice.integrityHash && integrityOk),
        },
        { status: 200, headers: SECURITY_HEADERS }
      );
    }

    return NextResponse.json(
      { valid: false, status: "INVALID" },
      { status: 404, headers: SECURITY_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { valid: false, status: "INVALID" },
      { status: 500, headers: SECURITY_HEADERS }
    );
  }
}
