"use client";

import React from "react";
import { AlertCircle, ChevronDown } from "lucide-react";
import { useFormContext } from "react-hook-form";
import { FieldIcon } from "@/shared/components/form-fields";
import { cn } from "@/shared/lib/utils";
import { DateInput } from "@/shared/ui/date-picker";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { type RelatedRecord, TaskRelatedRecordPicker } from "../TaskRelatedRecordPicker";
import { PRIORITY_OPTIONS, type TaskFormValues } from "./task-modal-schema";

export function TaskGeneralTab({
  isEditMode,
  isPastDue,
  employees,
  fallbackUser,
  relatedRecord,
  onSelectRecord,
}: {
  isEditMode: boolean;
  isPastDue: boolean;
  employees: Array<{ id?: string; userId?: string; name: string }>;
  fallbackUser?: { id?: string; name?: string | null } | null;
  relatedRecord: RelatedRecord | null;
  onSelectRecord: (record: RelatedRecord | null) => void;
}) {
  const form = useFormContext<TaskFormValues>();
  const [showMoreDetails, setShowMoreDetails] = React.useState(() =>
    Boolean(isEditMode || relatedRecord || form.getValues("description"))
  );

  return (
    <div className="space-y-4">
      {/* Title */}
      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem className="space-y-1.5">
            <Label
              required
              className="crm-type-caption font-bold text-muted-foreground uppercase tracking-widest"
            >
              Task Title
            </Label>
            <div className="relative flex items-center w-full group">
              <FieldIcon iconName="tasks" />
              <FormControl>
                <Input
                  placeholder="Enter task title"
                  className="h-10 pl-9 text-sm font-medium"
                  autoFocus
                  {...field}
                />
              </FormControl>
            </div>
            <FormMessage className="text-xs" />
          </FormItem>
        )}
      />

      {/* Assign To + Priority */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="assignedToId"
          render={({ field }) => (
            <FormItem className="space-y-1.5">
              <Label
                required
                className="crm-type-caption font-bold text-muted-foreground uppercase tracking-widest"
              >
                Assign To
              </Label>
              <Select onValueChange={field.onChange} value={field.value}>
                <div className="relative flex items-center w-full group">
                  <FieldIcon iconName="employees" />
                  <FormControl>
                    <SelectTrigger className="h-10 w-full pl-9 text-sm font-medium">
                      <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                  </FormControl>
                </div>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id || emp.userId || ""}>
                      {emp.name}
                    </SelectItem>
                  ))}
                  {employees.length === 0 && fallbackUser?.id && (
                    <SelectItem value={fallbackUser.id}>
                      {fallbackUser.name || "Me"}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              <FormMessage className="text-xs" />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="priority"
          render={({ field }) => (
            <FormItem className="space-y-1.5">
              <Label className="crm-type-caption font-bold text-muted-foreground uppercase tracking-widest">
                Priority
              </Label>
              <Select onValueChange={field.onChange} value={field.value}>
                <div className="relative flex items-center w-full group">
                  <FieldIcon iconName="flag" />
                  <FormControl>
                    <SelectTrigger className="h-10 w-full pl-9 text-sm font-medium">
                      <SelectValue placeholder="Select priority" />
                    </SelectTrigger>
                  </FormControl>
                </div>
                <SelectContent>
                  {PRIORITY_OPTIONS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      <div className="flex items-center gap-2">
                        <span className={cn("size-2 rounded-full", p.dot)} />
                        <span>{p.label}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormItem>
          )}
        />
      </div>

      {/* Due Date */}
      <FormField
        control={form.control}
        name="dueDate"
        render={({ field }) => (
          <FormItem className="space-y-1.5">
            <FormLabel
              required
              className="crm-type-caption font-bold text-muted-foreground uppercase tracking-widest"
            >
              Due Date
            </FormLabel>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FormControl>
                <DateInput
                  {...field}
                  value={field.value.split("T")[0]}
                  onChange={(date) =>
                    field.onChange(date + "T" + (field.value.split("T")[1] ?? ""))
                  }
                  className="h-10 text-sm"
                  required
                />
              </FormControl>
              <div className="relative flex items-center w-full group">
                <FieldIcon iconName="clock" />
                <Input
                  type="time"
                  value={field.value.split("T")[1] ?? ""}
                  onChange={(event) =>
                    field.onChange(field.value.split("T")[0] + "T" + event.target.value)
                  }
                  className="h-10 pl-9 text-sm"
                  aria-label="Due time"
                  required
                />
              </div>
            </div>
            {isPastDue && (
              <p className="crm-type-caption text-amber-600 flex items-center gap-1 font-semibold">
                <AlertCircle className="size-3" />
                This date is in the past
              </p>
            )}
            <FormMessage className="text-xs" />
          </FormItem>
        )}
      />

      <button
        type="button"
        onClick={() => setShowMoreDetails((prev) => !prev)}
        aria-expanded={showMoreDetails}
        className="flex w-full items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground cursor-pointer"
      >
        <span>
          {showMoreDetails ? "Hide extra details" : "More details (description & linked record)"}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 transition-transform",
            showMoreDetails && "rotate-180"
          )}
        />
      </button>

      {showMoreDetails && (
        <div className="space-y-4 rounded-lg border border-border/60 bg-muted/20 p-4">
          {/* Description */}
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem className="space-y-1.5">
                <Label className="crm-type-caption font-bold text-muted-foreground uppercase tracking-widest">
                  Description
                </Label>
                <div className="relative flex w-full group">
                  <FieldIcon iconName="alignLeft" align="top" />
                  <FormControl>
                    <Textarea
                      placeholder={
                        isEditMode
                          ? "Enter task description or context..."
                          : "Enter task notes or context..."
                      }
                      className="resize-none min-h-18 pl-9 text-sm"
                      {...field}
                    />
                  </FormControl>
                </div>
              </FormItem>
            )}
          />

          {/* Related Record */}
          <TaskRelatedRecordPicker
            relatedRecord={relatedRecord}
            onSelectRecord={onSelectRecord}
          />
        </div>
      )}
    </div>
  );
}
