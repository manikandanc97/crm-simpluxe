import * as z from "zod";

export const scheduleMeetingSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters"),
  date: z.date(),
  time: z.string().min(1, "Time is required"),
  notes: z.string().optional(),
  leadId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  quotationId: z.string().optional().nullable(),
  taskId: z.string().optional().nullable(),
  dealId: z.string().optional().nullable(),
}).refine(data => data.leadId || data.customerId || data.quotationId || data.dealId, {
  message: "Meeting must be linked to a Lead, Customer, or Deal",
  path: ["leadId"]
});

export const logMeetingSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters"),
  date: z.date(),
  time: z.string().min(1, "Time is required"),
  notes: z.string().optional(),
  outcome: z.string().optional(),
  duration: z.coerce.number().min(1, "Duration must be at least 1 minute").optional().default(30),
  leadId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  quotationId: z.string().optional().nullable(),
  taskId: z.string().optional().nullable(),
  dealId: z.string().optional().nullable(),
}).refine(data => data.leadId || data.customerId || data.quotationId || data.dealId, {
  message: "Meeting must be linked to a Lead, Customer, or Deal",
  path: ["leadId"]
});


