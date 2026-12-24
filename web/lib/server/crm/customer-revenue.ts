import { Prisma } from "@prisma/client";

const ZERO = new Prisma.Decimal(0);

/**
 * Recomputes a customer's authoritative collected revenue from all successful,
 * non-reversed Payment rows linked via either an Invoice or a Project.
 * The aggregate reads Payment rows directly, so a receipt matching both paths contributes once.
 */
export async function syncCustomerRevenue(
  tx: Prisma.TransactionClient,
  tenantId: string,
  customerId: string | null | undefined
): Promise<Prisma.Decimal> {
  if (!customerId) return ZERO;

  // Serialize recomputations even when the receipts belong to different projects.
  const [customer] = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Customer"
    WHERE "id" = ${customerId} AND "tenantId" = ${tenantId}
    FOR NO KEY UPDATE
  `;
  if (!customer) return ZERO;

  const payments = await tx.payment.aggregate({
    where: {
      tenantId,
      status: "SUCCESS",
      reversedAt: null,
      OR: [
        { invoice: { customerId, tenantId } },
        { project: { customerId, tenantId } },
      ],
    },
    _sum: { amount: true },
  });
  const rounded = payments._sum.amount ?? ZERO;
  await tx.customer.update({
    where: { id: customerId, tenantId },
    data: { revenue: rounded },
  });

  return rounded;
}
