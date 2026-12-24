import { ProjectPaymentType, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertCanAccessProjectRecord, assertPermission, hasPermission, PAYMENT_ACTIONS, PAYMENT_MODULE, PROJECT_ACTIONS, PROJECT_MODULE } from "@/lib/server/auth/permissions";
import { syncCustomerRevenue } from "@/lib/server/crm/customer-revenue";
import { assertProjectNotClosedForFinancialMutation } from "@/lib/server/crm/projects";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const bodySchema = z.object({
  amount: z.union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().finite().positive()]),
  paymentType: z.nativeEnum(ProjectPaymentType).default(ProjectPaymentType.ADVANCE),
  paymentMethod: z.string().trim().min(1).max(40).default("BANK_TRANSFER"),
  paymentDate: z.string().datetime().optional(),
  referenceNumber: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(["SUCCESS", "PENDING", "FAILED"]).default("SUCCESS"),
}).strict();

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.VIEW_FINANCIALS);
    const { id } = await context.params;
    const project = await prisma.project.findFirst({ where: { id, tenantId: ctx.tenantId, deletedAt: null }, select: { id: true, ownerId: true, status: true } });
    if (!project) throw new ApiError(404, "Project not found.");
    assertCanAccessProjectRecord(ctx, project);
    const payments = await prisma.payment.findMany({ where: { tenantId: ctx.tenantId, OR: [{ projectId: id }, { invoice: { projectId: id } }] }, orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }], include: { allocations: true, createdBy: { select: { id: true, name: true } }, reversedBy: { select: { id: true, name: true } } } });
    const canCorrectPayments = project.status !== "CLOSED" && hasPermission(ctx, PAYMENT_MODULE, PAYMENT_ACTIONS.DELETE);
    return NextResponse.json({
      success: true,
      payments: payments.map((payment) => ({
        ...payment,
        canEdit: canCorrectPayments && payment.projectId === id && !payment.invoiceId &&
          payment.status === "SUCCESS" && !payment.reversedAt,
      })),
    });
  } catch (error) { return handleApiError(error); }
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, PAYMENT_MODULE, PAYMENT_ACTIONS.CREATE, "You do not have permission to record project payments.");
    const { id } = await context.params;
    let raw: unknown;
    try { raw = await request.json(); } catch { throw new ApiError(400, "Invalid JSON request body."); }
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid payment details.");
    const input = parsed.data;
    const result = await prisma.$transaction(async (tx) => {
      const [lockedProject] = await tx.$queryRaw<Array<{ id: string; ownerId: string | null; customerId: string | null; currency: string }>>`SELECT "id", "ownerId", "customerId", "currency" FROM "Project" WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "deletedAt" IS NULL FOR UPDATE`;
      if (!lockedProject) throw new ApiError(404, "Project not found.");
      assertCanAccessProjectRecord(ctx, lockedProject);
      await assertProjectNotClosedForFinancialMutation(tx, ctx.tenantId, id, "record a payment");
      const trimmedRef = input.referenceNumber?.trim() || null;
      if (trimmedRef) {
        const dup = await tx.payment.findFirst({ where: { tenantId: ctx.tenantId, OR: [{ projectId: id }, { invoice: { projectId: id, tenantId: ctx.tenantId } }], referenceNumber: trimmedRef, status: "SUCCESS", reversedAt: null }, select: { id: true } });
        if (dup) throw new ApiError(409, `A successful payment with reference "${trimmedRef}" is already recorded for this project.`);
      }
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payment_number_${ctx.tenantId}`}))`;
      const seq = await tx.$queryRaw<Array<{ next: number }>>`SELECT COALESCE(MAX(RIGHT("paymentNumber", 6)::int),0)+1 AS next FROM "Payment" WHERE "tenantId" = ${ctx.tenantId} AND "paymentNumber" ~ '^PAY-[0-9]{4}-[0-9]{6}$'`;
      const amount = new Prisma.Decimal(String(input.amount)).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      if (amount.lte(0)) throw new ApiError(400, "Payment amount must be greater than zero.");
      const paymentNumber = `PAY-${new Date().getFullYear()}-${String(Number(seq[0]?.next ?? 1)).padStart(6, "0")}`;
      const payment = await tx.payment.create({ data: { tenantId: ctx.tenantId, projectId: id, paymentType: input.paymentType, paymentNumber, amount, currency: lockedProject.currency || "INR", paymentMethod: input.paymentMethod, paymentDate: input.paymentDate ? new Date(input.paymentDate) : new Date(), referenceNumber: trimmedRef, notes: input.notes ?? null, status: input.status, createdById: ctx.user.id } });
      if (input.status === "SUCCESS") {
        await syncCustomerRevenue(tx, ctx.tenantId, lockedProject.customerId);
      }
      await tx.timelineEvent.create({ data: { tenantId: ctx.tenantId, userId: ctx.user.id, projectId: id, customerId: lockedProject.customerId ?? undefined, action: "PAYMENT_RECORDED", description: `Project payment ${paymentNumber} recorded.`, metadata: { paymentId: payment.id, paymentType: input.paymentType, amount: amount.toFixed(2), status: input.status } } });
      return payment;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, payment: result }, { status: 201 });
  } catch (error) { return handleApiError(error); }
}
