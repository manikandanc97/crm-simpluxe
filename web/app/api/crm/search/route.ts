import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField } from "@/lib/server/encryption";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const query = (request.nextUrl.searchParams.get("q") || "").trim();

    if (!query || query.length < 2) {
      return NextResponse.json({ success: true, data: [] });
    }

    const { tenantId } = ctx;
    const isRestricted =
      ctx.role.name !== "ADMIN" &&
      ctx.role.name !== "MANAGER" &&
      !ctx.tenantUser.isOrgOwner &&
      !ctx.user.isSuperAdmin;

    const ownerFilter = isRestricted ? { assignedToId: ctx.user.id } : {};
    const dealOwnerFilter = isRestricted ? { ownerId: ctx.user.id } : {};

    const [leads, customers, companies, deals, tasks] = await Promise.all([
      prisma.lead.findMany({
        where: { tenantId, deletedAt: null, ...ownerFilter },
        take: 20,
        select: { id: true, name: true, email: true, company: true },
      }),
      prisma.customer.findMany({
        where: { tenantId, deletedAt: null, ...ownerFilter },
        take: 20,
        select: { id: true, name: true, email: true, company: true },
      }),
      prisma.company.findMany({
        where: { tenantId, deletedAt: null, ...dealOwnerFilter },
        take: 20,
        select: { id: true, name: true, email: true },
      }),
      prisma.deal.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...dealOwnerFilter,
          name: { contains: query, mode: "insensitive" },
        },
        take: 10,
        select: { id: true, name: true, value: true },
      }),
      prisma.task.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(isRestricted
            ? {
                OR: [{ assignedToId: ctx.user.id }, { createdById: ctx.user.id }],
              }
            : {}),
          title: { contains: query, mode: "insensitive" },
        },
        take: 30,
        select: {
          id: true,
          title: true,
          priority: true,
        },
      }),
    ]);

    const lowerQ = query.toLowerCase();

    const decryptedLeads = leads
      .map((l) => ({
        id: l.id,
        name: decryptField(l.name) || "",
        email: decryptField(l.email) || "",
        company: decryptField(l.company) || "",
      }))
      .filter(
        (l) =>
          l.name.toLowerCase().includes(lowerQ) ||
          l.email.toLowerCase().includes(lowerQ) ||
          l.company.toLowerCase().includes(lowerQ)
      )
      .slice(0, 10);

    const decryptedCustomers = customers
      .map((c) => ({
        id: c.id,
        name: decryptField(c.name) || "",
        email: decryptField(c.email) || "",
        company: decryptField(c.company) || "",
      }))
      .filter(
        (c) =>
          c.name.toLowerCase().includes(lowerQ) ||
          c.email.toLowerCase().includes(lowerQ) ||
          c.company.toLowerCase().includes(lowerQ)
      )
      .slice(0, 10);

    const decryptedCompanies = companies
      .map((c) => ({
        id: c.id,
        name: decryptField(c.name) || "",
        email: decryptField(c.email) || "",
      }))
      .filter(
        (c) =>
          c.name.toLowerCase().includes(lowerQ) ||
          c.email.toLowerCase().includes(lowerQ)
      )
      .slice(0, 10);

    const data = [
      ...decryptedLeads.map((l) => ({
        id: l.id,
        title: l.name,
        subtitle: l.company || l.email || "Lead",
        type: "Lead",
        url: `/leads/${l.id}`,
      })),
      ...decryptedCustomers.map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: c.company || c.email || "Customer",
        type: "Customer",
        url: "/contacts?type=customer",
      })),
      ...decryptedCompanies.map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: c.email || "Company",
        type: "Company",
        url: `/companies/${c.id}`,
      })),
      ...deals.map((d) => ({
        id: d.id,
        title: d.name,
        subtitle: `Value: ${String(d.value)}`,
        type: "Deal",
        url: "/deals",
      })),
      ...tasks.map((t) => ({
        id: t.id,
        title: t.title,
        subtitle: t.priority || "Task",
        type: "Task",
        url: `/tasks`,
      })),
    ];

    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
