"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { endOfDay, format, isValid, parseISO, startOfDay } from "date-fns";
import { Check, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { FormModal } from "@/shared/components/crm/FormModal";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import {
  FieldIcon,
  FormInput,
  FormSelect,
  FormDatePicker,
  FormTextarea,
} from "@/shared/components/form-fields";
import { FormSubmitButton } from "@/shared/components/form-submit-button";
import { AppIcon } from "@/shared/components/icons/icon-registry";
import { useDirtyForm } from "@/shared/hooks/use-dirty-form";
import { Button } from "@/shared/ui/button";
import { Switch } from "@/shared/ui/switch";
import { Label } from "@/shared/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { cn } from "@/shared/lib/utils";
import {
  extractCalendarApiError,
  useCreateCalendarEvent,
  useUpdateCalendarEvent,
  type CalendarEventInput,
  type CalendarEventRecord,
  type CalendarEventType,
} from "@/features/calendar/hooks/use-calendar-events";

type EditableEventType = Exclude<CalendarEventType, "TASK">;

const EVENT_TYPE_OPTIONS: { value: EditableEventType; label: string }[] = [
  { value: "MEETING", label: "Meeting" },
  { value: "CALL", label: "Call" },
  { value: "FOLLOW_UP", label: "Follow-up" },
  { value: "HOLIDAY", label: "Holiday" },
  { value: "LEAVE", label: "Leave" },
  { value: "BIRTHDAY", label: "Birthday" },
];

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function parseTime24(value?: string): { hour12: number; minute: string; period: "AM" | "PM" } {
  const [hStr, mStr] = (value || "10:00").split(":");
  const h24 = Number.parseInt(hStr || "10", 10);
  const m = Number.parseInt(mStr || "0", 10);
  const safeH24 = Number.isFinite(h24) ? Math.min(23, Math.max(0, h24)) : 10;
  const safeM = Number.isFinite(m) ? Math.min(59, Math.max(0, m)) : 0;
  const period: "AM" | "PM" = safeH24 >= 12 ? "PM" : "AM";
  const hour12 = safeH24 % 12 === 0 ? 12 : safeH24 % 12;
  return { hour12, minute: String(safeM).padStart(2, "0"), period };
}

function toTime24(hour12: number, minute: string, period: "AM" | "PM"): string {
  let h24 = hour12 % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

function formatTimeOptionLabel(value: string): string {
  const { hour12, minute, period } = parseTime24(value);
  return `${hour12}:${minute} ${period}`;
}

function addMinutesToTime(value: string, minutesToAdd: number): string {
  const [hStr, mStr] = value.split(":");
  const total =
    (Number.parseInt(hStr || "0", 10) * 60 + Number.parseInt(mStr || "0", 10)) +
    minutesToAdd;
  const clamped = Math.min(23 * 60 + 59, Math.max(0, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const STATUS_OPTIONS: { value: "SCHEDULED" | "COMPLETED" | "CANCELLED"; label: string }[] = [
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const REMINDER_OPTIONS: { value: string; label: string }[] = [
  { value: "none", label: "No reminder" },
  { value: "0", label: "At time of event" },
  { value: "10", label: "10 minutes before" },
  { value: "15", label: "15 minutes before" },
  { value: "30", label: "30 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

function deriveReminderOffset(
  startTime: Date,
  reminderAt?: string | null
): string {
  if (!reminderAt) return "none";
  const parsedReminder = parseISO(reminderAt);
  if (!isValid(parsedReminder)) return "none";
  const diffMinutes = Math.round(
    (startTime.getTime() - parsedReminder.getTime()) / 60000
  );
  const exact = REMINDER_OPTIONS.find(
    (opt) => opt.value !== "none" && Number(opt.value) === diffMinutes
  );
  return exact ? exact.value : "10";
}

function computeReminderIso(startDate: Date, reminderOffset: string): string | null {
  if (!reminderOffset || reminderOffset === "none") return null;
  const minutes = Number.parseInt(reminderOffset, 10);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  return new Date(startDate.getTime() - minutes * 60_000).toISOString();
}

const eventFormSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    type: z.enum(["MEETING", "CALL", "FOLLOW_UP", "HOLIDAY", "LEAVE", "BIRTHDAY"]),
    status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]),
    isAllDay: z.boolean(),
    startDate: z.date(),
    endDate: z.date(),
    startTime: z.string(),
    endTime: z.string(),
    reminderOffset: z.string(),
    location: z.string().max(500).optional(),
    notes: z.string().max(5000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.isAllDay) {
      if (startOfDay(data.endDate) < startOfDay(data.startDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "End date must be on or after start date",
          path: ["endDate"],
        });
      }
      return;
    }

    if (!data.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Start time is required",
        path: ["startTime"],
      });
    }
    if (!data.endTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time is required",
        path: ["endTime"],
      });
    }
    if (data.startTime && data.endTime && data.endTime <= data.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time must be after start time",
        path: ["endTime"],
      });
    }
  });

type EventFormValues = z.infer<typeof eventFormSchema>;

function FormTimePicker({
  name,
  label,
  required = false,
  onSelectValue,
}: {
  name: "startTime" | "endTime";
  label: string;
  required?: boolean;
  onSelectValue?: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const hourRef = useRef<HTMLButtonElement | null>(null);
  const minuteRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      hourRef.current?.scrollIntoView({ block: "center" });
      minuteRef.current?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <FormField
      name={name}
      render={({ field }) => {
        const { hour12, minute, period } = parseTime24(field.value);
        const updateTime = (
          nextHour: number,
          nextMinute: string,
          nextPeriod: "AM" | "PM"
        ) => {
          const nextValue = toTime24(nextHour, nextMinute, nextPeriod);
          field.onChange(nextValue);
          onSelectValue?.(nextValue);
        };

        return (
          <FormItem className="group">
            <FormLabel required={required}>{label}</FormLabel>
            <Popover modal open={open} onOpenChange={setOpen}>
              <div className="relative flex items-center w-full">
                <FieldIcon iconName="clock" />
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={open}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      className={cn(
                        "h-9 w-full justify-between rounded-md border border-input bg-background pl-9 pr-3 text-xs font-medium text-foreground shadow-xs hover:border-border hover:bg-background",
                        !field.value && "text-muted-foreground"
                      )}
                    >
                      <span className="truncate tabular-nums">
                        {field.value ? formatTimeOptionLabel(field.value) : "Select time"}
                      </span>
                      <ChevronDown className="ml-2 size-4 shrink-0 text-muted-foreground" />
                    </Button>
                  </FormControl>
                </PopoverTrigger>
              </div>
              <PopoverContent
                side="bottom"
                align="start"
                sideOffset={4}
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                className="pointer-events-auto w-[216px] rounded-xl border border-border bg-popover p-2 shadow-elevated"
              >
                <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 pb-1.5 border-b border-border/60 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground text-center">
                  <span>Hr</span>
                  <span>Min</span>
                  <span className="w-11">Mer</span>
                </div>
                <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 pt-1.5">
                  {/* Hour column */}
                  <div
                    role="listbox"
                    aria-label={`${label} hour`}
                    className="max-h-48 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5"
                  >
                    {HOURS_12.map((h) => {
                      const isSelected = h === hour12;
                      return (
                        <button
                          key={h}
                          ref={isSelected ? hourRef : undefined}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => updateTime(h, minute, period)}
                          className={cn(
                            "flex w-full items-center justify-center rounded-md py-1 text-xs tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          {String(h).padStart(2, "0")}
                        </button>
                      );
                    })}
                  </div>

                  {/* Minute column (00-59) */}
                  <div
                    role="listbox"
                    aria-label={`${label} minute`}
                    className="max-h-48 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5"
                  >
                    {MINUTES_60.map((m) => {
                      const isSelected = m === minute;
                      return (
                        <button
                          key={m}
                          ref={isSelected ? minuteRef : undefined}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => updateTime(hour12, m, period)}
                          className={cn(
                            "flex w-full items-center justify-center rounded-md py-1 text-xs tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>

                  {/* AM / PM column */}
                  <div
                    role="listbox"
                    aria-label={`${label} AM or PM`}
                    className="flex flex-col gap-1 w-11"
                  >
                    {(["AM", "PM"] as const).map((p) => {
                      const isSelected = p === period;
                      return (
                        <button
                          key={p}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => updateTime(hour12, minute, p)}
                          className={cn(
                            "flex w-full items-center justify-center rounded-md py-1.5 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-end pt-2 mt-2 border-t border-border/60">
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => setOpen(false)}
                    className="h-7 px-3 text-xs"
                  >
                    <Check className="size-3.5 mr-1" />
                    Done
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

interface EventFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate?: Date;
  event?: CalendarEventRecord | null;
  onSaved?: (saved: CalendarEventRecord) => void;
}

function getDefaultTimeRange(baseDate: Date) {
  const now = new Date();
  const isToday = baseDate.toDateString() === now.toDateString();
  let startHour = 10;
  if (isToday) {
    startHour = Math.min(22, Math.max(9, now.getHours() + 1));
  }
  const endHour = Math.min(23, startHour + 1);
  return {
    startTime: `${String(startHour).padStart(2, "0")}:00`,
    endTime: `${String(endHour).padStart(2, "0")}:00`,
  };
}

function combineDateAndTime(date: Date, time: string): Date {
  const [hoursStr, minutesStr] = time.split(":");
  const hours = Number.parseInt(hoursStr || "0", 10);
  const minutes = Number.parseInt(minutesStr || "0", 10);
  const combined = new Date(date);
  combined.setHours(
    Number.isFinite(hours) ? hours : 0,
    Number.isFinite(minutes) ? minutes : 0,
    0,
    0
  );
  return combined;
}

function normalizeEditableType(type?: CalendarEventType): EditableEventType {
  if (!type || type === "TASK") return "MEETING";
  return type;
}

function normalizeStatus(status?: string): "SCHEDULED" | "COMPLETED" | "CANCELLED" {
  if (status === "COMPLETED" || status === "CANCELLED") return status;
  return "SCHEDULED";
}

function looksLikeUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

function buildInitialValues(
  event?: CalendarEventRecord | null,
  defaultDate?: Date
): EventFormValues {
  if (event && event.source === "meeting") {
    const parsedStart = parseISO(event.startTime);
    const parsedEnd = parseISO(event.endTime);
    const safeStart = isValid(parsedStart) ? parsedStart : new Date();
    const safeEnd = isValid(parsedEnd) ? parsedEnd : safeStart;
    return {
      title: event.title ?? "",
      type: normalizeEditableType(event.type),
      status: normalizeStatus(event.status),
      isAllDay: Boolean(event.isAllDay),
      startDate: safeStart,
      endDate: safeEnd,
      startTime: format(safeStart, "HH:mm"),
      endTime: format(safeEnd, "HH:mm"),
      reminderOffset: deriveReminderOffset(safeStart, event.reminderAt),
      location: event.location ?? "",
      notes: event.description ?? "",
    };
  }

  const base = defaultDate ? new Date(defaultDate) : new Date();
  const defaults = getDefaultTimeRange(base);
  return {
    title: "",
    type: "MEETING",
    status: "SCHEDULED",
    isAllDay: false,
    startDate: base,
    endDate: base,
    startTime: defaults.startTime,
    endTime: defaults.endTime,
    reminderOffset: "10",
    location: "",
    notes: "",
  };
}

export function EventFormModal({
  open,
  onOpenChange,
  defaultDate,
  event,
  onSaved,
}: EventFormModalProps) {
  const isEditing = Boolean(event && event.source === "meeting");
  const createMutation = useCreateCalendarEvent();
  const updateMutation = useUpdateCalendarEvent();
  const isPending = createMutation.isPending || updateMutation.isPending;
  const [formError, setFormError] = useState<string | null>(null);

  const initialValues = useMemo(
    () => buildInitialValues(event, defaultDate),
    [event, defaultDate]
  );

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    mode: "onChange",
    defaultValues: initialValues,
  });

  const { isDirty, resetDirty } = useDirtyForm(form, initialValues);
  const isAllDay = form.watch("isAllDay");
  const selectedType = form.watch("type");
  const startDate = form.watch("startDate");

  useEffect(() => {
    if (!open) return;
    resetDirty(initialValues);
    form.clearErrors();
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialValues]);

  // Auto-switch to all-day when picking Holiday/Leave/Birthday
  useEffect(() => {
    if (
      selectedType === "HOLIDAY" ||
      selectedType === "LEAVE" ||
      selectedType === "BIRTHDAY"
    ) {
      if (!form.getValues("isAllDay")) {
        form.setValue("isAllDay", true, { shouldValidate: true, shouldDirty: true });
      }
      if (!isEditing && form.getValues("reminderOffset") === "10") {
        form.setValue("reminderOffset", "none", { shouldDirty: true });
      }
    }
  }, [selectedType, form, isEditing]);

  const onSubmit = async (data: EventFormValues) => {
    setFormError(null);

    const finalStart = data.isAllDay
      ? startOfDay(data.startDate)
      : combineDateAndTime(data.startDate, data.startTime);
    const finalEnd = data.isAllDay
      ? endOfDay(data.endDate < data.startDate ? data.startDate : data.endDate)
      : combineDateAndTime(data.startDate, data.endTime);

    const trimmedLocation = (data.location ?? "").trim();
    const payload: CalendarEventInput = {
      title: data.title.trim(),
      type: data.type,
      status: isEditing ? data.status : "SCHEDULED",
      visibility: "PRIVATE",
      isAllDay: data.isAllDay,
      isOnline: looksLikeUrl(trimmedLocation),
      startTime: finalStart.toISOString(),
      endTime: finalEnd.toISOString(),
      reminderAt: computeReminderIso(finalStart, data.reminderOffset),
      location: trimmedLocation || null,
      description: (data.notes ?? "").trim() || null,
    };

    try {
      let saved: CalendarEventRecord;
      if (isEditing && event) {
        saved = await updateMutation.mutateAsync({ id: event.id, data: payload });
        toast.success("Event updated");
      } else {
        saved = await createMutation.mutateAsync(payload);
        toast.success("Event created");
      }
      resetDirty(data);
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      const message = extractCalendarApiError(
        error,
        isEditing ? "Failed to update event." : "Failed to create event."
      );
      setFormError(message);
      toast.error(message);
    }
  };

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? "Edit Event" : "New Event"}
      size="md"
      isDirty={isDirty}
      contentClassName="pt-1"
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
            >
              {formError}
            </div>
          )}

          <FormInput
            name="title"
            label="Title"
            placeholder="Enter event title"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormSelect
              name="type"
              label="Type"
              placeholder="Select type"
              options={EVENT_TYPE_OPTIONS}
              required
            />

            {isEditing ? (
              <FormSelect
                name="status"
                label="Status"
                placeholder="Select status"
                options={STATUS_OPTIONS}
                required
              />
            ) : (
              <FormSelect
                name="reminderOffset"
                label="Reminder"
                placeholder="Select reminder"
                options={REMINDER_OPTIONS}
              />
            )}
          </div>

          {isAllDay ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="relative">
                <div className="absolute right-0 -top-0.5 z-10 flex items-center gap-1.5 h-5">
                  <Label
                    htmlFor="event-all-day"
                    className="text-xs font-medium text-muted-foreground cursor-pointer leading-none"
                  >
                    All day
                  </Label>
                  <Switch
                    id="event-all-day"
                    checked={isAllDay}
                    className="scale-90 origin-right"
                    onCheckedChange={(checked) => {
                      form.setValue("isAllDay", checked, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                      if (checked && form.getValues("endDate") < form.getValues("startDate")) {
                        form.setValue("endDate", form.getValues("startDate"), {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }
                    }}
                  />
                </div>
                <FormDatePicker
                  name="startDate"
                  label="Start Date"
                  placeholder="Select date"
                  required
                  disabled={() => false}
                />
              </div>

              <FormDatePicker
                name="endDate"
                label="End Date"
                placeholder="Select end date"
                required
                disabled={(date) => date < startOfDay(startDate)}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="relative">
                <div className="absolute right-0 -top-0.5 z-10 flex items-center gap-1.5 h-5">
                  <Label
                    htmlFor="event-all-day"
                    className="text-xs font-medium text-muted-foreground cursor-pointer leading-none"
                  >
                    All day
                  </Label>
                  <Switch
                    id="event-all-day"
                    checked={isAllDay}
                    className="scale-90 origin-right"
                    onCheckedChange={(checked) => {
                      form.setValue("isAllDay", checked, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                      if (checked && form.getValues("endDate") < form.getValues("startDate")) {
                        form.setValue("endDate", form.getValues("startDate"), {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }
                    }}
                  />
                </div>
                <FormDatePicker
                  name="startDate"
                  label="Date"
                  placeholder="Select date"
                  required
                  disabled={() => false}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-start">
                <FormTimePicker
                  name="startTime"
                  label="Start Time"
                  required
                  onSelectValue={(nextStart) => {
                    const currentEnd = form.getValues("endTime");
                    if (!currentEnd || currentEnd <= nextStart) {
                      form.setValue("endTime", addMinutesToTime(nextStart, 60), {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    }
                  }}
                />
                <FormTimePicker
                  name="endTime"
                  label="End Time"
                  required
                />
              </div>
            </div>
          )}

          {isEditing ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormSelect
                name="reminderOffset"
                label="Reminder"
                placeholder="Select reminder"
                options={REMINDER_OPTIONS}
              />
              <FormInput
                name="location"
                label="Location / Link"
                placeholder="Enter location or meeting link"
                iconName="mapPin"
              />
            </div>
          ) : (
            <FormInput
              name="location"
              label="Location / Link"
              placeholder="Enter location or meeting link"
              iconName="mapPin"
            />
          )}

          <FormTextarea
            name="notes"
            label="Notes"
            placeholder="Enter notes..."
            className="[&_textarea]:min-h-20"
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              <AppIcon name="close" size={15} className="mr-1.5" />
              Cancel
            </Button>
            <FormSubmitButton
              iconName={isEditing ? "check" : "calendar"}
              isDirty={isDirty}
              isPending={isPending}
              loadingText={isEditing ? "Saving..." : "Creating..."}
            >
              {isEditing ? "Save Changes" : "Create Event"}
            </FormSubmitButton>
          </div>
        </form>
      </Form>
    </FormModal>
  );
}
