import { LeadPriority, LeadStage, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { encryptField, encryptWithHash, hashField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BATCH_SIZE = 100;

const importRequestSchema = z.object({
  leads: z.array(z.record(z.string(), z.unknown())).min(1).max(MAX_BATCH_SIZE),
  duplicateStrategy: z.enum(["skip", "update", "create"]).default("skip"),
});

const VALID_STAGES = new Set<string>(Object.values(LeadStage));
const VALID_PRIORITIES = new Set<string>(Object.values(LeadPriority));

function normalizeString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value).trim();
  return "";
}

function parseStage(value: unknown): LeadStage {
  const raw = normalizeString(value).toUpperCase().replace(/\s+/g, "_");
  if (!raw || raw === "NEW_LEAD") return LeadStage.NEW;
  if (VALID_STAGES.has(raw)) return raw as LeadStage;
  if (raw === "QUALIFIED") return LeadStage.CONTACTED;
  if (raw === "CLOSED_WON") return LeadStage.WON;
  if (raw === "CLOSED_LOST") return LeadStage.LOST;
  return LeadStage.NEW;
}

function parsePriority(value: unknown): LeadPriority {
  const raw = normalizeString(value).toUpperCase();
  if (VALID_PRIORITIES.has(raw)) return raw as LeadPriority;
  if (raw === "URGENT" || raw === "CRITICAL") return LeadPriority.HIGH;
  return LeadPriority.MEDIUM;
}

function parseValue(value: unknown): Prisma.Decimal {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return new Prisma.Decimal(value.toFixed(2));
  }
  const cleaned = normalizeString(value).replace(/[^0-9.-]/g, "");
  const parsed = Number.parseFloat(cleaned);
  if (Number.isFinite(parsed) && parsed >= 0) {
    return new Prisma.Decimal(parsed.toFixed(2));
  }
  return new Prisma.Decimal(0);
}

function parseTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeString(item))
      .filter((item) => item.length > 0)
      .slice(0, 20);
  }
  const raw = normalizeString(value);
  if (!raw) return [];
  return raw
    .split(/[,;|]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, 20);
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = await request.json().catch(() => null);
    const parsed = importRequestSchema.safeParse(body);

    if (!parsed.success) {
      throw new ApiError(
        400,
        `Invalid import payload. Expected 1-${MAX_BATCH_SIZE} lead rows.`
      );
    }

    const { leads: rows, duplicateStrategy } = parsed.data;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // Precompute normalized emails and hashes to batch-query existing leads once
    const rowHashes = rows.map((row) => {
      const email = normalizeString(row.email).toLowerCase();
      return email && emailRegex.test(email) ? hashField(email) : null;
    });
    const uniqueHashes = Array.from(
      new Set(rowHashes.filter((h): h is string => Boolean(h)))
    );

    const existingByHash = new Map<string, string>();
    if (duplicateStrategy !== "create" && uniqueHashes.length > 0) {
      const existing = await prisma.lead.findMany({
        where: {
          tenantId: ctx.tenantId,
          deletedAt: null,
          emailHash: { in: uniqueHashes },
        },
        select: { id: true, emailHash: true },
      });
      for (const item of existing) {
        if (item.emailHash && !existingByHash.has(item.emailHash)) {
          existingByHash.set(item.emailHash, item.id);
        }
      }
    }

    let imported = 0;
    let skipped = 0;
    let failed = 0;
    const failedRows: Array<Record<string, unknown>> = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const name = normalizeString(row.name);
      const email = normalizeString(row.email).toLowerCase();
      const company = normalizeString(row.company);
      const phone = normalizeString(row.phone);
      const source = normalizeString(row.source) || "Bulk Import";
      const noteText = normalizeString(row.notes);
      const stage = parseStage(row.status);
      const priority = parsePriority(row.priority);
      const value = parseValue(row.valueAmount ?? row.value);
      const tags = parseTags(row.tags);

      if (!name) {
        failed += 1;
        failedRows.push({ ...row, ErrorReason: "Missing Full Name" });
        continue;
      }

      if (!email || !emailRegex.test(email)) {
        failed += 1;
        failedRows.push({ ...row, ErrorReason: "Invalid email format" });
        continue;
      }

      const emailHash = rowHashes[i] ?? hashField(email);
      const existingLeadId =
        duplicateStrategy !== "create" && emailHash
          ? existingByHash.get(emailHash)
          : undefined;

      if (existingLeadId && duplicateStrategy === "skip") {
        skipped += 1;
        continue;
      }

      try {
        const encryptedEmail = encryptWithHash(email);
        const encryptedName = encryptField(name) || "";
        const encryptedCompany = encryptField(company) || "";
        const encryptedPhone = phone ? encryptField(phone) : null;

        if (existingLeadId && duplicateStrategy === "update") {
          await prisma.$transaction(async (tx) => {
            await tx.lead.update({
              where: { id: existingLeadId, tenantId: ctx.tenantId },
              data: {
                name: encryptedName,
                company: encryptedCompany,
                email: encryptedEmail.encrypted || "",
                emailHash: encryptedEmail.hash,
                phone: encryptedPhone,
                source,
                stage,
                priority,
                value,
                tags,
                updatedById: ctx.user.id,
                lastActivityAt: new Date(),
              },
            });

            if (noteText) {
              await tx.note.create({
                data: {
                  tenantId: ctx.tenantId,
                  leadId: existingLeadId,
                  message: encryptField(noteText) || noteText,
                  userId: ctx.user.id,
                },
              });
            }

            await tx.timelineEvent.create({
              data: {
                tenantId: ctx.tenantId,
                leadId: existingLeadId,
                action: "Lead Updated",
                description: "Lead updated via bulk import",
                userId: ctx.user.id,
              },
            });
          });
          imported += 1;
          continue;
        }

        const created = await prisma.$transaction(async (tx) => {
          const lead = await tx.lead.create({
            data: {
              tenantId: ctx.tenantId,
              name: encryptedName,
              company: encryptedCompany,
              email: encryptedEmail.encrypted || "",
              emailHash: encryptedEmail.hash,
              phone: encryptedPhone,
              source,
              stage,
              priority,
              value,
              tags,
              createdById: ctx.user.id,
              updatedById: ctx.user.id,
              lastActivityAt: new Date(),
            },
            select: { id: true },
          });

          if (noteText) {
            await tx.note.create({
              data: {
                tenantId: ctx.tenantId,
                leadId: lead.id,
                message: encryptField(noteText) || noteText,
                userId: ctx.user.id,
              },
            });
          }

          await tx.timelineEvent.create({
            data: {
              tenantId: ctx.tenantId,
              leadId: lead.id,
              action: "Lead Created",
              description: "Lead created via bulk import",
              userId: ctx.user.id,
            },
          });

          return lead;
        });

        // Track newly created hash so duplicates inside the same batch respect strategy
        if (duplicateStrategy !== "create" && encryptedEmail.hash) {
          existingByHash.set(encryptedEmail.hash, created.id);
        }
        imported += 1;
      } catch (err) {
        failed += 1;
        failedRows.push({
          ...row,
          ErrorReason:
            err instanceof Error ? err.message : "Failed to save lead row",
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        imported,
        skipped,
        failed,
        failedRows,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
