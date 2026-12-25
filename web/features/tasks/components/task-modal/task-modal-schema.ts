import * as z from "zod";

export const taskFormSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters"),
  description: z.string(),
  assignedToId: z.string().min(1, "Please assign this task"),
  priority: z.enum(["URGENT", "HIGH", "MEDIUM", "LOW"]),
  dueDate: z.iso.datetime({
    local: true,
    precision: -1,
    error: "Enter a valid due date and time",
  }),
  checklist: z.array(
    z.object({
      id: z.string(),
      title: z.string().min(1),
      completed: z.boolean(),
    })
  ),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;

export const PRIORITY_OPTIONS = [
  { value: "URGENT", label: "Urgent", dot: "bg-chart-1" },
  { value: "HIGH", label: "High", dot: "bg-destructive" },
  { value: "MEDIUM", label: "Medium", dot: "bg-warning" },
  { value: "LOW", label: "Low", dot: "bg-info" },
] as const;

export const getDefaultDueDate = () =>
  new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
