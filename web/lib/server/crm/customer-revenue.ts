import { Prisma } from "@prisma/client";

const ZERO = new Prisma.Decimal(0);

/**
 * Recomputes a customer's authoritative collected revenue from all successful,
 * non-reversed Payment rows linked via either an Invoice or a Project.
 * Deduplicates by Payment.id so allocated invoice+project payments are never double-counted.
 */
export async function syncCustomerRevenue(
  tx: Prisma.TransactionClient,
  tenantId: string,
  customerId: string | null | undefined
): Promise<Prisma.Decimal> {
  if (!customerId) return ZERO;

  const customer = await tx.customer.findFirst({
    where: { id: customerId, tenantId },
    select: { id: true },
  });
  if (!customer) return ZERO;

  const payments = await tx.payment.findMany({
    where: {
      tenantId,
      status: "SUCCESS",
      reversedAt: null,
      OR: [
        { invoice: { customerId, tenantId } },
        { project: { customerId, tenantId } },
      ],
    },
    select: { id: true, amount: true },
  });

  const seen = new Set<string>();
  let total = ZERO;
  for (const p of payments) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    total = total.plus(p.amount);
  }

  const rounded = total.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  await tx.customer.update({
    where: { id: customerId, tenantId },
    data: { revenue: rounded },
  });

  return rounded;
}
