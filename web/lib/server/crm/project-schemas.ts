import { MilestoneStatus, ProjectStatus, ProjectTaxBasis } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "@/lib/server/http";

export const PROJECT_PAYMENT_STATUS_FILTERS = [
  "UNSPECIFIED_TAX_BASIS",
  "UNBILLED",
  "PENDING",
  "PARTIALLY_PAID",
  "PAID",
] as const;

export const PROJECT_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "name",
  "status",
  "deadline",
  "startDate",
  "contractValue",
  "receivedAmount",
  "outstandingAmount",
  "unbilledAmount",
  "invoicedTotalAmount",
] as const;

const idSchema = z.string().trim().min(1, "ID cannot be empty.").max(128);

const moneyInputSchema = z
  .union([
    z.number().finite().min(0, "Amount must be non-negative."),
    z
      .string()
      .trim()
      .regex(/^\d+(\.\d{1,2})?$/, "Amount must be a non-negative decimal with at most 2 decimal places."),
  ])
  .transform((val) => String(val));

const optionalNullableDateSchema = z
  .union([
    z.string().trim().refine(
      (val) => val === "" || !Number.isNaN(new Date(val).getTime()),
      "Invalid date string."
    ),
    z.null(),
  ])
  .transform((val) => (val === "" ? null : val))
  .optional();

const currencySchema = z
  .string()
  .trim()
  .min(3)
  .max(10)
  .regex(/^[A-Za-z]{3,10}$/, "Currency must be a valid alphabetic code.")
  .transform((val) => val.toUpperCase());

const selectableTaxBasisSchema = z.enum([
  ProjectTaxBasis.EXCLUSIVE_OF_TAX,
  ProjectTaxBasis.INCLUSIVE_OF_TAX,
]);

export const createProjectSchema = z
  .object({
    dealId: idSchema,
    companyId: idSchema.nullable().optional(),
    customerId: idSchema.nullable().optional(),
    ownerId: idSchema.nullable().optional(),
    name: z.string().trim().min(1, "Project name is required.").max(200),
    description: z.string().max(5000).nullable().optional(),
    contractValue: moneyInputSchema.optional(),
    taxBasis: selectableTaxBasisSchema.optional(),
    currency: currencySchema.optional(),
    startDate: optionalNullableDateSchema,
    deadline: optionalNullableDateSchema,
  })
  .strict();

export const updateProjectSchema = z
  .object({
    companyId: idSchema.nullable().optional(),
    customerId: idSchema.nullable().optional(),
    ownerId: idSchema.nullable().optional(),
    name: z.string().trim().min(1, "Project name cannot be empty.").max(200).optional(),
    description: z.string().max(5000).nullable().optional(),
    contractValue: moneyInputSchema.optional(),
    taxBasis: selectableTaxBasisSchema.optional(),
    currency: currencySchema.optional(),
    startDate: optionalNullableDateSchema,
    deadline: optionalNullableDateSchema,
    deliveredAt: optionalNullableDateSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update.",
  });

export const transitionProjectStatusSchema = z
  .object({
    status: z.nativeEnum(ProjectStatus),
    reason: z.string().trim().max(1000).optional(),
    effectiveDate: optionalNullableDateSchema,
    deliveredAt: optionalNullableDateSchema,
  })
  .strict();

export const closeProjectSchema = z
  .object({
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export const reopenProjectSchema = z
  .object({
    reason: z.string().trim().min(1, "A reason is required to reopen a closed project.").max(1000),
    targetStatus: z
      .enum([ProjectStatus.COMPLETED, ProjectStatus.IN_PROGRESS])
      .optional(),
  })
  .strict();

export const createMilestoneSchema = z
  .object({
    title: z.string().trim().min(1, "Milestone title is required.").max(200),
    description: z.string().max(5000).nullable().optional(),
    amount: moneyInputSchema.optional(),
    dueDate: optionalNullableDateSchema,
    status: z.nativeEnum(MilestoneStatus).optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const updateMilestoneSchema = z
  .object({
    title: z.string().trim().min(1, "Milestone title cannot be empty.").max(200).optional(),
    description: z.string().max(5000).nullable().optional(),
    amount: moneyInputSchema.optional(),
    dueDate: optionalNullableDateSchema,
    status: z.nativeEnum(MilestoneStatus).optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update.",
  });

export const listProjectsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z.union([z.nativeEnum(ProjectStatus), z.literal("ALL")]).optional(),
  paymentStatus: z
    .union([z.enum(PROJECT_PAYMENT_STATUS_FILTERS), z.literal("ALL")])
    .optional(),
  taxBasis: z.union([z.nativeEnum(ProjectTaxBasis), z.literal("ALL")]).optional(),
  ownerId: z.string().trim().min(1).max(128).optional(),
  companyId: z.string().trim().min(1).max(128).optional(),
  customerId: z.string().trim().min(1).max(128).optional(),
  dealId: z.string().trim().min(1).max(128).optional(),
  sortBy: z.enum(PROJECT_SORT_FIELDS).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export function parseWithZod<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path?.length ? `${firstIssue.path.join(".")}: ` : "";
    throw new ApiError(
      400,
      `${path}${firstIssue?.message || "Invalid request payload."}`,
      "VALIDATION_ERROR"
    );
  }
  return result.data;
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "Invalid JSON request body.", "INVALID_JSON");
  }
  return parseWithZod(schema, raw);
}
