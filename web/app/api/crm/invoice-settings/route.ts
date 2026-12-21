import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { toNumber } from "@/lib/server/crm/formatters";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);

    let settings = await prisma.tenantInvoiceSettings.findUnique({
      where: { tenantId: ctx.tenantId },
    });

    if (!settings) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: ctx.tenantId },
        select: { name: true, address: true, taxId: true, currency: true },
      });

      settings = await prisma.tenantInvoiceSettings.create({
        data: {
          tenantId: ctx.tenantId,
          legalName: tenant?.name || "Company Name",
          billingAddress: tenant?.address || "",
          gstin: tenant?.taxId || "",
          invoicePrefix: "INV",
          nextInvoiceNumber: 1,
          financialYear: "2026-2027",
          taxType: "GST",
          defaultTaxRate: 18.0,
          country: "India",
          defaultNotes: "Thank you for doing business with us.",
          defaultTerms: "Payment is due within 15 days of invoice date.",
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        ...settings,
        defaultTaxRate: toNumber(settings.defaultTaxRate),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const dto = (await request.json().catch(() => ({}))) as {
      invoicePrefix?: string;
      nextInvoiceNumber?: number;
      financialYear?: string;
      gstin?: string;
      pan?: string;
      legalName?: string;
      billingAddress?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      country?: string;
      bankName?: string;
      accountNumber?: string;
      ifscCode?: string;
      accountHolderName?: string;
      upiId?: string;
      defaultNotes?: string;
      defaultTerms?: string;
      taxType?: string;
      defaultTaxRate?: number;
    };

    const existing = await prisma.tenantInvoiceSettings.findUnique({
      where: { tenantId: ctx.tenantId },
    });

    const dataToSave: Omit<
      Prisma.TenantInvoiceSettingsUncheckedCreateInput,
      "tenantId"
    > = {
      ...(dto.invoicePrefix !== undefined
        ? { invoicePrefix: dto.invoicePrefix.toUpperCase().trim() }
        : {}),
      ...(dto.nextInvoiceNumber !== undefined
        ? { nextInvoiceNumber: Math.max(1, dto.nextInvoiceNumber) }
        : {}),
      ...(dto.financialYear !== undefined
        ? { financialYear: dto.financialYear }
        : {}),
      ...(dto.gstin !== undefined ? { gstin: dto.gstin?.toUpperCase() } : {}),
      ...(dto.pan !== undefined ? { pan: dto.pan?.toUpperCase() } : {}),
      ...(dto.legalName !== undefined ? { legalName: dto.legalName } : {}),
      ...(dto.billingAddress !== undefined
        ? { billingAddress: dto.billingAddress }
        : {}),
      ...(dto.city !== undefined ? { city: dto.city } : {}),
      ...(dto.state !== undefined ? { state: dto.state } : {}),
      ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode } : {}),
      ...(dto.country !== undefined ? { country: dto.country } : {}),
      ...(dto.bankName !== undefined ? { bankName: dto.bankName } : {}),
      ...(dto.accountNumber !== undefined
        ? { accountNumber: dto.accountNumber }
        : {}),
      ...(dto.ifscCode !== undefined
        ? { ifscCode: dto.ifscCode?.toUpperCase() }
        : {}),
      ...(dto.accountHolderName !== undefined
        ? { accountHolderName: dto.accountHolderName }
        : {}),
      ...(dto.upiId !== undefined ? { upiId: dto.upiId } : {}),
      ...(dto.defaultNotes !== undefined
        ? { defaultNotes: dto.defaultNotes }
        : {}),
      ...(dto.defaultTerms !== undefined
        ? { defaultTerms: dto.defaultTerms }
        : {}),
      ...(dto.taxType !== undefined ? { taxType: dto.taxType } : {}),
      ...(dto.defaultTaxRate !== undefined
        ? { defaultTaxRate: dto.defaultTaxRate }
        : {}),
    };

    const updated = existing
      ? await prisma.tenantInvoiceSettings.update({
          where: { tenantId: ctx.tenantId },
          data: dataToSave,
        })
      : await prisma.tenantInvoiceSettings.create({
          data: {
            tenantId: ctx.tenantId,
            ...dataToSave,
          },
        });

    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        defaultTaxRate: toNumber(updated.defaultTaxRate),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
