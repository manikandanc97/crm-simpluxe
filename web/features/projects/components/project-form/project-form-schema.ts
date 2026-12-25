import { z } from "zod";

export const NONE_VALUE = "__NONE__";

export const projectFormSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(200),
  dealId: z.string().optional(),
  companyId: z.string().optional(),
  customerId: z.string().optional(),
  ownerId: z.string().optional(),
  description: z.string().max(5000).optional(),
  contractValue: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v),
      "Enter a non-negative amount with up to 2 decimal places"
    )
    .optional(),
  taxBasis: z.enum(["UNSPECIFIED", "EXCLUSIVE_OF_TAX", "INCLUSIVE_OF_TAX"]),
  status: z.enum([
    "NOT_STARTED",
    "IN_PROGRESS",
    "CLIENT_REVIEW",
    "ON_HOLD",
    "COMPLETED",
    "CLOSED",
    "CANCELLED",
  ]),
  startDate: z.string().optional(),
});

export type ProjectFormValues = z.infer<typeof projectFormSchema>;
