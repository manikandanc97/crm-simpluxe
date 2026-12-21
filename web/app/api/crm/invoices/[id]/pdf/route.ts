import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { getInvoiceByIdForTenant } from "@/lib/server/finance/invoice-helpers";
import { generateInvoiceHtml } from "@/lib/server/finance/invoice-pdf";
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
    const { id } = await context.params;

    const invoice = await getInvoiceByIdForTenant(ctx.tenantId, id);
    if (!invoice) {
      throw new ApiError(404, "Invoice not found.");
    }

    const [settings, tenant] = await Promise.all([
      prisma.tenantInvoiceSettings.findUnique({
        where: { tenantId: ctx.tenantId },
      }),
      prisma.tenant.findUnique({ where: { id: ctx.tenantId } }),
    ]);

    const companyObj =
      invoice.company && typeof invoice.company === "object"
        ? (invoice.company as { name?: string | null; phone?: string | null })
        : undefined;
    const billingAddr =
      invoice.customerBillingAddress &&
      typeof invoice.customerBillingAddress === "object" &&
      !Array.isArray(invoice.customerBillingAddress)
        ? (invoice.customerBillingAddress as Record<string, string | undefined>)
        : undefined;

    const html = generateInvoiceHtml({
      invoiceNumber: invoice.invoiceNumber || invoice.id.slice(0, 8),
      invoiceDate: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      status: invoice.status,
      currency: invoice.currency,
      paymentTerms: invoice.paymentTerms,
      companyName: settings?.legalName || tenant?.name || "Company",
      companyAddress: settings?.billingAddress || tenant?.address,
      companyCity: settings?.city,
      companyState: settings?.state,
      companyPostalCode: settings?.postalCode,
      companyCountry: settings?.country,
      companyGstin: settings?.gstin || tenant?.taxId,
      companyPan: settings?.pan,
      companyLogo: tenant?.logo,
      bankName: settings?.bankName,
      accountNumber: settings?.accountNumber,
      ifscCode: settings?.ifscCode,
      accountHolderName: settings?.accountHolderName,
      upiId: settings?.upiId,
      customerName: invoice.customer?.name,
      customerCompany: companyObj?.name || invoice.customer?.company,
      customerEmail: invoice.customer?.email,
      customerPhone: companyObj?.phone || null,
      customerAddress: billingAddr?.address,
      customerCity: billingAddr?.city,
      customerState: billingAddr?.state,
      customerPostalCode: billingAddr?.postalCode,
      customerGstin: billingAddr?.gstin,
      customerPan: billingAddr?.pan,
      items: invoice.items,
      subtotal: invoice.subtotal,
      discountAmount: invoice.discountAmount,
      taxableAmount: invoice.taxableAmount,
      cgstAmount: invoice.cgstAmount,
      sgstAmount: invoice.sgstAmount,
      igstAmount: invoice.igstAmount,
      otherTaxAmount: invoice.otherTaxAmount,
      roundOff: invoice.roundOff,
      totalAmount: invoice.totalAmount,
      paidAmount: invoice.paidAmount,
      balanceAmount: invoice.balanceAmount,
      notes: invoice.notes,
      termsAndConditions: invoice.termsAndConditions,
    });

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
