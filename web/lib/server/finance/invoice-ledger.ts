import { Prisma } from "@prisma/client";

const ZERO = new Prisma.Decimal(0);

export async function refreshInvoiceLedger(
  tx: Prisma.TransactionClient,
  tenantId: string,
  invoiceId: string
) {
  const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId } });
  if (!invoice) return null;

  const active = { status: "SUCCESS", reversedAt: null };
  const [direct, allocated] = await Promise.all([
    tx.payment.aggregate({
      where: { tenantId, invoiceId, ...active },
      _sum: { amount: true },
    }),
    tx.projectPaymentAllocation.aggregate({
      where: { tenantId, invoiceId, payment: { invoiceId: null, ...active } },
      _sum: { amount: true },
    }),
  ]);

  const paidAmount = (direct._sum.amount ?? ZERO).plus(allocated._sum.amount ?? ZERO);
  const total = invoice.totalAmount.gt(0) ? invoice.totalAmount : invoice.amount;
  const balanceAmount = Prisma.Decimal.max(ZERO, total.minus(paidAmount));
  let status = invoice.status;
  if (!["CANCELLED", "VOID", "REFUNDED"].includes(status)) {
    status = balanceAmount.eq(0) && total.gt(0)
      ? "PAID"
      : paidAmount.gt(0)
        ? "PARTIALLY_PAID"
        : invoice.sentAt || invoice.issuedAt || status === "SENT"
          ? "SENT"
          : "DRAFT";
  }
  return tx.invoice.update({
    where: { id: invoiceId, tenantId },
    data: {
      paidAmount,
      balanceAmount,
      status,
      paidAt: status === "PAID" ? invoice.paidAt ?? new Date() : null,
    },
    select: { balanceAmount: true, status: true },
  });
}
