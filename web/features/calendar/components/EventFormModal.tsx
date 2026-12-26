"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { endOfDay, startOfDay } from "date-fns";
import { toast } from "sonner";
import { FormModal } from "@/shared/components/crm/FormModal";
import { Form } from "@/shared/ui/form";
import {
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
import {
  extractCalendarApiError,
  useCreateCalendarEvent,
  useUpdateCalendarEvent,
  type CalendarEventInput,
  type CalendarEventRecord,
} from "@/features/calendar/hooks/use-calendar-events";
import {
  addMinutesToTime,
  buildInitialValues,
  combineDateAndTime,
  computeReminderIso,
  eventFormSchema,
  EVENT_TYPE_OPTIONS,
  looksLikeUrl,
  REMINDER_OPTIONS,
  STATUS_OPTIONS,
  type EventFormValues,
} from "./event-form/event-form-helpers";
import { FormTimePicker } from "./event-form/FormTimePicker";

interface EventFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate?: Date;
  event?: CalendarEventRecord | null;
  onSaved?: (saved: CalendarEventRecord) => void;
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
  const isAllDay = useWatch({ control: form.control, name: "isAllDay" });
  const selectedType = useWatch({ control: form.control, name: "type" });
  const startDate = useWatch({ control: form.control, name: "startDate" });

  const [prevOpenForError, setPrevOpenForError] = useState(open);
  if (open !== prevOpenForError) {
    setPrevOpenForError(open);
    if (open) {
      setFormError(null);
    }
  }

  useEffect(() => {
    if (!open) return;
    resetDirty(initialValues);
    form.clearErrors();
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

  const allDaySwitch = (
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
  );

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="relative">
              {allDaySwitch}
              <FormDatePicker
                name="startDate"
                label={isAllDay ? "Start Date" : "Date"}
                placeholder="Select date"
                required
                disabled={() => false}
              />
            </div>

            {isAllDay ? (
              <FormDatePicker
                name="endDate"
                label="End Date"
                placeholder="Select end date"
                required
                disabled={(date) => date < startOfDay(startDate)}
              />
            ) : (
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
            )}
          </div>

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

          <div className="crm-modal-actions flex justify-end gap-3 pt-4 border-t border-border">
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
