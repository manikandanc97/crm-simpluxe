"use client";

import React from "react";
import { useFormContext } from "react-hook-form";
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormDescription,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Button } from "@/shared/ui/button";
import { CalendarPopover, DateInput } from "@/shared/ui/date-picker";
import { cn } from "@/shared/lib/utils";
import { format } from "date-fns";
import { CalendarIcon, type LucideIcon } from "lucide-react";
import { AppIcon } from "@/shared/components/icons/icon-registry";

export function resolveFormFieldIcon(name?: string, label?: string, type?: string): string | undefined {
  const n = (name || "").toLowerCase();
  const l = (label || "").toLowerCase();
  const t = (type || "").toLowerCase();
  const combined = `${n} ${l} ${t}`;

  // Auth & security
  if (t === "password" || combined.includes("password")) return "lock";
  if (combined.includes("role") || combined.includes("permission")) return "security";

  // Contact channels
  if (t === "email" || combined.includes("email") || combined.includes("mail")) return "mail";
  if (t === "tel" || combined.includes("phone") || combined.includes("mobile")) return "phone";
  if (combined.includes("website") || combined.includes("url") || combined.includes("domain")) return "globe";
  if (combined.includes("link")) return "externalLink";

  // Location & tax / IDs
  if (combined.includes("address") || combined.includes("location") || combined.includes("city")) return "mapPin";
  if (combined.includes("gstin") || combined.includes("taxid") || combined.includes("tax id") || combined.includes("revision") || combined.includes("number") || combined.includes("quoteid")) return "hash";

  // Dates & time
  if (combined.includes("validtill") || combined.includes("valid until") || combined.includes("expiry") || combined.includes("duedate") || combined.includes("due date") || combined.includes("expectedclosedate") || combined.includes("close date")) return "calendarClock";
  if (combined.includes("duration") || (combined.includes("time") && !combined.includes("timezone"))) return "clock";
  if (combined.includes("timezone")) return "globe";
  if (t === "date" || t === "datetime-local" || combined.includes("date") || combined.includes("followup") || combined.includes("follow-up")) return "calendar";

  // Financial & numeric
  if (combined.includes("probability") || combined.includes("percent") || combined.includes("discount") || (combined.includes("tax") && !combined.includes("basis")) || combined.includes("gst")) return "percent";
  if (combined.includes("value") || combined.includes("price") || combined.includes("revenue") || combined.includes("amount") || combined.includes("budget") || combined.includes("cost") || combined.includes("rate") || combined.includes("currency")) return "currency";
  if (combined.includes("taxbasis") || combined.includes("gst basis")) return "invoices";

  // Entities & people
  if (combined.includes("industry") || combined.includes("sector")) return "industry";
  if (combined.includes("department") || combined.includes("team")) return "teamPerformance";
  if (combined.includes("company") || combined.includes("organization")) return "companies";
  if (combined.includes("deal")) return "deals";
  if (combined.includes("project")) return "modules";
  if (combined.includes("lead")) return "userPlus";
  if (combined.includes("assignee") || combined.includes("assigned") || combined.includes("owner")) return "employees";
  if (combined.includes("customer") || combined.includes("client") || combined.includes("contact") || combined.includes("user") || combined.includes("name")) return "user";

  // Classification
  if (combined.includes("priority")) return "flag";
  if (combined.includes("status") || combined.includes("stage") || combined.includes("tag")) return "tag";
  if (combined.includes("target")) return "target";

  // Content & notes
  if (combined.includes("note") || combined.includes("outcome") || combined.includes("remark")) return "stickyNote";
  if (combined.includes("description") || combined.includes("summary") || combined.includes("scope")) return "alignLeft";
  if (combined.includes("task")) return "tasks";
  if (combined.includes("title") || combined.includes("subject")) return "type";

  return undefined;
}

export function FieldIcon({
  name,
  label,
  type,
  icon,
  iconName,
  align = "center",
  className,
}: {
  name?: string;
  label?: string;
  type?: string;
  icon?: LucideIcon | React.ComponentType<{ className?: string }>;
  iconName?: string;
  align?: "center" | "top";
  className?: string;
}) {
  const resolved = iconName || resolveFormFieldIcon(name, label, type);
  if (!icon && !resolved) return null;
  return (
    <div
      className={cn(
        "absolute left-3 flex items-center justify-center text-muted-foreground/70 pointer-events-none z-10 transition-colors group-focus-within:text-primary",
        align === "top" ? "top-3" : "top-1/2 -translate-y-1/2",
        className
      )}
    >
      <AppIcon
        name={resolved}
        icon={icon}
        size={15}
        disableHover={true}
        className="text-muted-foreground/70 group-focus-within:text-primary transition-colors"
      />
    </div>
  );
}

interface BaseFieldProps {
  name: string;
  label: string;
  placeholder?: string;
  description?: string;
  className?: string;
  type?: string;
  icon?: LucideIcon | React.ComponentType<{ className?: string }>;
  iconName?: string;
  hideIcon?: boolean;
  required?: boolean;
}

export const FormInput = ({
  name,
  label,
  placeholder,
  description,
  className,
  type,
  icon,
  iconName,
  hideIcon = false,
  required = false,
}: BaseFieldProps) => {
  const { control } = useFormContext();
  const resolvedIconName = !hideIcon && type !== "date" ? (iconName || resolveFormFieldIcon(name, label, type)) : undefined;

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("group", className)}>
          <FormLabel required={required}>{label}</FormLabel>
          <div className="relative flex items-center w-full">
            {(icon || resolvedIconName) && (
              <FieldIcon icon={icon} iconName={resolvedIconName} />
            )}
            <FormControl>
              {type === "date" ? (
                <DateInput placeholder={placeholder} required={required} {...field} />
              ) : (
                <Input
                  type={type}
                  placeholder={placeholder}
                  className={cn((icon || resolvedIconName) ? "pl-9" : "")}
                  {...field}
                />
              )}
            </FormControl>
          </div>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
};

export const FormTextarea = ({
  name,
  label,
  placeholder,
  description,
  className,
  icon,
  iconName,
  hideIcon = false,
  required = false,
}: BaseFieldProps) => {
  const { control } = useFormContext();
  const resolvedIconName = !hideIcon ? (iconName || resolveFormFieldIcon(name, label)) : undefined;

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("group", className)}>
          <FormLabel required={required}>{label}</FormLabel>
          <div className="relative flex w-full">
            {(icon || resolvedIconName) && (
              <FieldIcon icon={icon} iconName={resolvedIconName} align="top" />
            )}
            <FormControl>
              <Textarea
                placeholder={placeholder}
                className={cn("min-h-32", (icon || resolvedIconName) ? "pl-9" : "")}
                {...field}
              />
            </FormControl>
          </div>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
};

interface FormSelectProps extends BaseFieldProps {
  options: { label: string; value: string }[];
}

export const FormSelect = ({
  name,
  label,
  placeholder,
  description,
  options,
  className,
  icon,
  iconName,
  hideIcon = false,
  required = false,
}: FormSelectProps) => {
  const { control } = useFormContext();
  const resolvedIconName = !hideIcon ? (iconName || resolveFormFieldIcon(name, label)) : undefined;

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("group", className)}>
          <FormLabel required={required}>{label}</FormLabel>
          <Select onValueChange={field.onChange} value={field.value} defaultValue={field.value}>
            <div className="relative flex items-center w-full">
              {(icon || resolvedIconName) && (
                <FieldIcon icon={icon} iconName={resolvedIconName} />
              )}
              <FormControl>
                <SelectTrigger className={cn("w-full", (icon || resolvedIconName) ? "pl-9" : "", className)}>
                  <SelectValue placeholder={placeholder} />
                </SelectTrigger>
              </FormControl>
            </div>
            <SelectContent>
              {options.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
};

interface FormDatePickerProps extends BaseFieldProps {
  disabled?: (date: Date) => boolean;
}

export const FormDatePicker = ({
  name,
  label,
  placeholder,
  description,
  className,
  disabled,
  icon,
  iconName,
  required = false,
}: FormDatePickerProps) => {
  const { control } = useFormContext();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={cn("flex flex-col group", className)}>
          <FormLabel required={required}>{label}</FormLabel>
          <CalendarPopover
            selected={field.value}
            onSelect={field.onChange}
            disabled={disabled ?? ((date) => date > new Date() || date < new Date(1900, 0, 1))}
            required={required}
            trigger={
              <FormControl>
                <div className="relative flex items-center w-full">
                  <FieldIcon icon={icon || CalendarIcon} iconName={iconName || "calendar"} />
                  <Button
                    type="button"
                    variant="outline"
                    ref={field.ref}
                    onBlur={field.onBlur}
                    className={cn(
                      "w-full justify-start pl-9 text-left font-normal",
                      !field.value && "text-muted-foreground"
                    )}
                  >
                    <span className="truncate">{field.value ? format(field.value, "PPP") : (placeholder || "Select date")}</span>
                  </Button>
                </div>
              </FormControl>
            }
          />
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
