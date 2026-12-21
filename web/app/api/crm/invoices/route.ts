import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  parsePagination,
  toNumber,
} from "@/lib/server/crm/formatters";
import { calculateInvoiceTotals } from "@/lib/server/finance/invoice-calculation";
import {
  allocateInvoiceNumber,
  assertRelatedRecordsBelongToTenant,
  checkIsInvoiceOverdue,
  INVOICE_LIST_SELECT,
} from "@/lib/server/finance/invoice-helpers";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const sp = request.nextUrl.searchParams;
    const { page, limit, skip, search } = parsePagination(sp, 20, 1000);
    const status = sp.get("status")?.trim();
    const customerId = sp.get("customerId")?.trim();
    const companyId = sp.get("companyId")?.trim();
    const dealId = sp.get("dealId")?.trim();
    const dateFrom = sp.get("dateFrom")?.trim();
    const dateTo = sp.get("dateTo")?.trim();

    const where: Prisma.InvoiceWhereInput = {
      tenantId: ctx.tenantId,
      ...(status && status !== "ALL" ? { status: status.toUpperCase() } : {}),
      ...(customerId ? { customerId } : {}),
      ...(companyId ? { companyId } : {}),
      ...(dealId ? { dealId } : {}),
      ...(dateFrom || dateTo
        ? {
            invoiceDate: {
              ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
              ...(dateTo ? { lte: new Date(dateTo) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { invoiceNumber: { contains: search, mode: "insensitive" } },
              { notes: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const currency = ctx.tenantUser.tenant.currency || "INR";
    const [invoices, total, statsRows] = await Promise.all([
      prisma.invoice.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: INVOICE_LIST_SELECT,
      }),
      prisma.invoice.count({ where }),
      prisma.$queryRaw<
        Array<{
          totalCount: number;
          sumTotalAmount: number;
          sumAmount: number;
          sumPaidAmount: number;
          paidCount: number;
          overdueCount: number;
          totalOverdue: number;
          pendingCount: number;
          totalPending: number;
        }>
      >`
        SELECT
          COUNT(*)::int AS "totalCount",
          COALESCE(SUM("totalAmount"), 0)::double precision AS "sumTotalAmount",
          COALESCE(SUM("amount"), 0)::double precision AS "sumAmount",
          COALESCE(SUM("paidAmount"), 0)::double precision AS "sumPaidAmount",
          COUNT(*) FILTER (WHERE "status" = 'PAID')::int AS "paidCount",
          COUNT(*) FILTER (
            WHERE "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED')
              AND "dueDate" IS NOT NULL
              AND "dueDate" < ${todayStart}
              AND "balanceAmount" > 0
          )::int AS "overdueCount",
          COALESCE(SUM("balanceAmount") FILTER (
            WHERE "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED')
              AND "dueDate" IS NOT NULL
              AND "dueDate" < ${todayStart}
              AND "balanceAmount" > 0
          ), 0)::double precision AS "totalOverdue",
          COUNT(*) FILTER (
            WHERE "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED')
              AND ("dueDate" IS NULL OR "dueDate" >= ${todayStart} OR "balanceAmount" <= 0)
          )::int AS "pendingCount",
          COALESCE(SUM("balanceAmount") FILTER (
            WHERE "status" NOT IN ('PAID', 'CANCELLED', 'VOID', 'REFUNDED')
              AND ("dueDate" IS NULL OR "dueDate" >= ${todayStart} OR "balanceAmount" <= 0)
          ), 0)::double precision AS "totalPending"
        FROM "Invoice"
        WHERE "tenantId" = ${ctx.tenantId}
      `,
    ]);

    const statsRow = statsRows[0];
    const totalInvoiced =
      Number(statsRow?.sumTotalAmount || 0) || Number(statsRow?.sumAmount || 0);
    const totalPaid = Number(statsRow?.sumPaidAmount || 0);
    const totalOverdue = Number(statsRow?.totalOverdue || 0);
    const totalPending = Number(statsRow?.totalPending || 0);
    const paidCount = Number(statsRow?.paidCount || 0);
    const overdueCount = Number(statsRow?.overdueCount || 0);
    const pendingCount = Number(statsRow?.pendingCount || 0);

    const stats = {
      totalInvoiced,
      totalInvoicedFormatted: formatCurrency(totalInvoiced, currency),
      totalPaid,
      totalPaidFormatted: formatCurrency(totalPaid, currency),
      totalPending,
      totalPendingFormatted: formatCurrency(totalPending, currency),
      totalOverdue,
      totalOverdueFormatted: formatCurrency(totalOverdue, currency),
      paidCount,
      pendingCount,
      overdueCount,
      totalCount: Number(statsRow?.totalCount || 0),
    };

    const mappedInvoices = invoices.map((inv) => {
      const tot = toNumber(inv.totalAmount || inv.amount);
      const pd = toNumber(inv.paidAmount);
      const bal = toNumber(inv.balanceAmount) || tot - pd;
      const isOverdue = checkIsInvoiceOverdue(inv.dueDate, bal, inv.status);
      const displayStatus =
        isOverdue && inv.status !== "CANCELLED" && inv.status !== "VOID"
          ? "OVERDUE"
          : inv.status;
      const curr = inv.currency || currency;

      return {
        id: inv.id,
        tenantId: inv.tenantId,
        customerId: inv.customerId,
        companyId: inv.companyId,
        dealId: inv.dealId,
        quotationId: inv.quotationId,
        invoiceNumber: inv.invoiceNumber || inv.id.slice(0, 8),
        invoiceDate: inv.invoiceDate.toISOString(),
        dueDate: inv.dueDate ? inv.dueDate.toISOString() : null,
        currency: curr,
        paymentTerms: inv.paymentTerms,
        status: displayStatus,
        subtotal: toNumber(inv.subtotal),
        discountAmount: toNumber(inv.discountAmount),
        taxableAmount: toNumber(inv.taxableAmount),
        cgstAmount: toNumber(inv.cgstAmount),
        sgstAmount: toNumber(inv.sgstAmount),
        igstAmount: toNumber(inv.igstAmount),
        roundOff: toNumber(inv.roundOff),
        totalAmount: tot,
        totalAmountFormatted: formatCurrency(tot, curr),
        paidAmount: pd,
        paidAmountFormatted: formatCurrency(pd, curr),
        balanceAmount: bal,
        balanceAmountFormatted: formatCurrency(bal, curr),
        customer: inv.customer,
        company: inv.company,
        deal: inv.deal,
        quotation: inv.quotation,
        paymentsCount: inv._count.payments,
        notes: inv.notes,
        createdAt: inv.createdAt.toISOString(),
        updatedAt: inv.updatedAt.toISOString(),
      };
    });

    return NextResponse.json({
      success: true,
      stats,
      invoices: mappedInvoices,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as {
      customerId?: string;
      companyId?: string;
      dealId?: string;
      quotationId?: string;
      invoiceNumber?: string;
      invoiceDate?: string;
      dueDate?: string;
      currency?: string;
      paymentTerms?: string;
      status?: string;
      amount?: number | string;
      items?: Array<{
        productId?: string;
        name: string;
        description?: string;
        quantity: number;
        unit?: string;
        unitPrice: number;
        discountType?: "PERCENTAGE" | "FIXED";
        discountValue?: number;
        taxRate?: number;
        sortOrder?: number;
      }>;
      discountType?: "PERCENTAGE" | "FIXED";
      discountValue?: number;
      notes?: string;
      termsAndConditions?: string;
      customerBillingAddress?: Record<string, unknown>;
      orgBillingAddress?: Record<string, unknown>;
    };

    const invoice = await prisma.$transaction(async (tx) => {
      const customerId = body.customerId || null;
      let companyId = body.companyId || null;

      const [settings, tenant, customer] = await Promise.all([
        tx.tenantInvoiceSettings.findUnique({
          where: { tenantId: ctx.tenantId },
        }),
        tx.tenant.findUnique({ where: { id: ctx.tenantId } }),
        customerId
          ? tx.customer.findFirst({
              where: { id: customerId, tenantId: ctx.tenantId },
              select: {
                id: true,
                name: true,
                email: true,
                company: true,
                companyId: true,
              },
            })
          : null,
      ]);

      if (customer?.companyId && !companyId) {
        companyId = customer.companyId;
      }

      await assertRelatedRecordsBelongToTenant(tx, ctx.tenantId, {
        customerId,
        companyId,
        dealId: body.dealId,
        quotationId: body.quotationId,
        productIds: body.items?.map((item) => item.productId),
      });

      const custState =
        typeof body.customerBillingAddress?.state === "string"
          ? body.customerBillingAddress.state
          : "";
      const isInterState = Boolean(
        settings?.state &&
          custState &&
          settings.state.trim().toLowerCase() !== custState.trim().toLowerCase()
      );

      const rawItems =
        body.items && body.items.length > 0
          ? body.items
          : [
              {
                name: "Custom Service / Product",
                quantity: 1,
                unitPrice: Number(body.amount || 0),
                taxRate: settings ? toNumber(settings.defaultTaxRate) : 18.0,
              },
            ];

      const calc = calculateInvoiceTotals({
        items: rawItems,
        invoiceDiscountType: body.discountType,
        invoiceDiscountValue: body.discountValue,
        isInterState,
        paidAmount: 0,
      });

      const customerBillingSnapshot =
        body.customerBillingAddress ||
        (customer
          ? {
              name: customer.name,
              email: customer.email,
              company: customer.company,
            }
          : null);
      const orgBillingSnapshot =
        body.orgBillingAddress ||
        (settings
          ? {
              legalName: settings.legalName,
              gstin: settings.gstin,
              pan: settings.pan,
              address: settings.billingAddress,
              bankName: settings.bankName,
              accountNumber: settings.accountNumber,
              ifscCode: settings.ifscCode,
              upiId: settings.upiId,
            }
          : { legalName: tenant?.name, address: tenant?.address });

      const invoiceNumber =
        body.invoiceNumber?.trim() ||
        (await allocateInvoiceNumber(
          ctx.tenantId,
          tx,
          settings?.invoicePrefix
        ));

      const created = await tx.invoice.create({
        data: {
          tenantId: ctx.tenantId,
          customerId,
          companyId,
          dealId: body.dealId || null,
          quotationId: body.quotationId || null,
          invoiceNumber,
          invoiceDate: body.invoiceDate
            ? new Date(body.invoiceDate)
            : new Date(),
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          currency: body.currency || tenant?.currency || "INR",
          paymentTerms:
            body.paymentTerms || settings?.defaultTerms || "DUE_ON_RECEIPT",
          status: body.status || "DRAFT",
          amount: calc.totalAmount,
          subtotal: calc.subtotal,
          discountType: calc.discountType,
          discountValue: calc.discountValue,
          discountAmount: calc.discountAmount,
          taxableAmount: calc.taxableAmount,
          cgstAmount: calc.cgstAmount,
          sgstAmount: calc.sgstAmount,
          igstAmount: calc.igstAmount,
          otherTaxAmount: calc.otherTaxAmount,
          roundOff: calc.roundOff,
          totalAmount: calc.totalAmount,
          paidAmount: 0,
          balanceAmount: calc.totalAmount,
          notes: body.notes || settings?.defaultNotes || null,
          termsAndConditions:
            body.termsAndConditions || settings?.defaultTerms || null,
          customerBillingAddress:
            (customerBillingSnapshot as Prisma.InputJsonValue) ??
            Prisma.JsonNull,
          orgBillingAddress:
            (orgBillingSnapshot as Prisma.InputJsonValue) ?? Prisma.JsonNull,
          createdById: ctx.user.id,
          items: {
            create: calc.items.map((it, idx) => ({
              productId: it.productId || null,
              name: it.name,
              description: it.description || null,
              quantity: it.quantity,
              unit: it.unit || "unit",
              unitPrice: it.unitPrice,
              discountType: it.discountType || null,
              discountValue: it.discountValue || 0,
              discountAmount: it.discountAmount,
              taxRate: it.taxRate,
              taxAmount: it.taxAmount,
              lineTotal: it.lineTotal,
              sortOrder: it.sortOrder ?? idx,
            })),
          },
        },
        include: {
          items: true,
          customer: true,
          company: true,
          deal: true,
          quotation: true,
        },
      });

      const curr = created.currency || "INR";
      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          action: "INVOICE_CREATED",
          description: `Invoice ${invoiceNumber} created for ${formatCurrency(calc.totalAmount, curr)}`,
          invoiceId: created.id,
          customerId: created.customerId,
          companyId: created.companyId,
          dealId: created.dealId,
          metadata: {
            invoiceId: created.id,
            invoiceNumber,
            totalAmount: calc.totalAmount,
            status: created.status,
          },
        },
      });

      return created;
    });

    return NextResponse.json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
