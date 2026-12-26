"use client";

import React, { useState } from "react";
import Link from "next/link";
import { format, isSameDay, isValid, parseISO } from "date-fns";
import {
  Clock,
  Bell,
  MapPin,
  User,
  FileText,
  Video,
  Trash2,
  Pencil,
  CheckCircle2,
  X,
  ExternalLink,
  Briefcase,
  Building2,
  Loader2,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/shared/ui/dialog";
import type { CalendarEventRecord } from "@/features/calendar/hooks/use-calendar-events";

interface EventModalProps {
  event: CalendarEventRecord | null;
  onClose: () => void;
  onEdit: (event: CalendarEventRecord) => void;
  onDelete: (eventId: string) => Promise<void> | void;
}

const TYPE_CONFIG: Record<string, { label: string; bg: string; text: string; border: string }> = {
  MEETING: { label: "Meeting", bg: "bg-success/10", text: "text-success", border: "border-success/25" },
  CALL: { label: "Call", bg: "bg-warning/15", text: "text-warning-foreground", border: "border-warning/30" },
  FOLLOW_UP: { label: "Follow-up", bg: "bg-warning/15", text: "text-warning-foreground", border: "border-warning/30" },
  TASK: { label: "Task", bg: "bg-info/10", text: "text-info", border: "border-info/25" },
  HOLIDAY: { label: "Holiday", bg: "bg-destructive/10", text: "text-destructive", border: "border-destructive/25" },
  LEAVE: { label: "Leave", bg: "bg-destructive/10", text: "text-destructive", border: "border-destructive/25" },
  BIRTHDAY: { label: "Birthday", bg: "bg-accent", text: "text-accent-foreground", border: "border-primary/20" },
};

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 w-8 h-8 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
        <Icon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="crm-type-overline text-muted-foreground/70">{label}</p>
        <div className="text-sm font-medium text-foreground mt-0.5 break-words">{value}</div>
      </div>
    </div>
  );
}

function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function formatReminderLabel(startTimeIso: string, reminderAtIso: string): string {
  const start = parseISO(startTimeIso);
  const reminder = parseISO(reminderAtIso);
  if (!isValid(reminder)) return "";
  if (isValid(start)) {
    const diffMinutes = Math.round((start.getTime() - reminder.getTime()) / 60000);
    if (diffMinutes === 0) return "At time of event";
    if (diffMinutes === 1440) return "1 day before";
    if (diffMinutes > 0 && diffMinutes % 60 === 0) {
      const hours = diffMinutes / 60;
      return `${hours} ${hours === 1 ? "hour" : "hours"} before`;
    }
    if (diffMinutes > 0) return `${diffMinutes} min before`;
  }
  return format(reminder, "MMM d, yyyy • h:mm a");
}

export function EventModal({ event, onClose, onEdit, onDelete }: EventModalProps) {
  const [confirmingEventId, setConfirmingEventId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const confirmingDelete = Boolean(event && confirmingEventId === event.id);

  const typeConf = event ? (TYPE_CONFIG[event.type] ?? TYPE_CONFIG.MEETING) : null;

  const timeLabel = (() => {
    if (!event) return "";
    const start = parseISO(event.startTime);
    const end = parseISO(event.endTime);
    if (!isValid(start)) return "";
    if (event.isAllDay) {
      if (isValid(end) && !isSameDay(start, end)) {
        return `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")} • All Day`;
      }
      return `${format(start, "MMM d, yyyy")} • All Day`;
    }
    if (!isValid(end)) return format(start, "MMM d, yyyy • h:mm a");
    if (!isSameDay(start, end)) {
      return `${format(start, "MMM d, h:mm a")} – ${format(end, "MMM d, yyyy h:mm a")}`;
    }
    return `${format(start, "MMM d, yyyy • h:mm a")} – ${format(end, "h:mm a")}`;
  })();

  const handleConfirmDelete = async () => {
    if (!event) return;
    setIsDeleting(true);
    try {
      await onDelete(event.id);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={!!event} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        {...(!event ? { "aria-describedby": undefined } : {})}
        className="sm:max-w-[440px] p-0 overflow-hidden"
        showCloseButton={true}
      >
        {event && (
          <>
            {/* Header Area */}
            <div className="flex flex-col gap-4 px-6 py-5 bg-muted/20 border-b border-border/50">
              <div className="flex items-center justify-between gap-4 pr-6">
                <span
                  className={cn(
                    "inline-flex items-center px-2.5 py-1 rounded-lg crm-type-overline border",
                    typeConf?.bg,
                    typeConf?.text,
                    typeConf?.border
                  )}
                >
                  {typeConf?.label}
                </span>

                {event.source === "meeting" && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Edit event"
                      onClick={() => onEdit(event)}
                      disabled={isDeleting}
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Delete event"
                      onClick={() => setConfirmingEventId(event.id)}
                      disabled={isDeleting}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
              <div>
                <DialogTitle className="text-xl font-bold leading-tight">{event.title}</DialogTitle>
                {timeLabel ? (
                  <DialogDescription className="flex items-center gap-1.5 mt-2 text-sm text-muted-foreground">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{timeLabel}</span>
                  </DialogDescription>
                ) : (
                  <DialogDescription className="sr-only">
                    {typeConf?.label ?? "Calendar"} event details
                  </DialogDescription>
                )}
              </div>
            </div>

            {/* Delete Confirmation Banner */}
            {confirmingDelete && (
              <div
                role="alert"
                className="mx-6 mt-4 flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5"
              >
                <p className="text-xs font-medium text-destructive">
                  Delete this event permanently?
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={isDeleting}
                    onClick={() => setConfirmingEventId(null)}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="xs"
                    disabled={isDeleting}
                    onClick={handleConfirmDelete}
                  >
                    {isDeleting && <Loader2 className="w-3 h-3 animate-spin" />}
                    Delete
                  </Button>
                </div>
              </div>
            )}

            {/* Content Area */}
            <div className="px-6 py-5 space-y-5 max-h-[60vh] overflow-y-auto">
              <div className="space-y-4">
                {event.reminderAt && (
                  <DetailRow
                    icon={Bell}
                    label="Reminder"
                    value={formatReminderLabel(event.startTime, event.reminderAt)}
                  />
                )}
                {event.location && (
                  <DetailRow
                    icon={event.isOnline ? Video : MapPin}
                    label={event.isOnline ? "Online Meeting" : "Location"}
                    value={
                      event.isOnline && isSafeHttpUrl(event.location) ? (
                        <a
                          href={event.location}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline break-all"
                        >
                          {event.location}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        event.location
                      )
                    }
                  />
                )}
                {event.assignedTo && (
                  <DetailRow
                    icon={User}
                    label="Assignee"
                    value={
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center crm-type-overline text-primary">
                          {event.assignedTo.name?.charAt(0).toUpperCase()}
                        </div>
                        {event.assignedTo.name}
                      </div>
                    }
                  />
                )}
                {event.relatedLead && (
                  <DetailRow
                    icon={FileText}
                    label="Related Lead"
                    value={
                      <span className="inline-flex items-center gap-1 flex-wrap">
                        <span className="font-semibold">{event.relatedLead.name}</span>
                        {event.relatedLead.company && (
                          <span className="text-muted-foreground">· {event.relatedLead.company}</span>
                        )}
                      </span>
                    }
                  />
                )}
                {event.relatedCustomer && (
                  <DetailRow
                    icon={Building2}
                    label="Related Customer"
                    value={
                      <span className="inline-flex items-center gap-1 flex-wrap">
                        <span className="font-semibold">{event.relatedCustomer.name}</span>
                        {event.relatedCustomer.company && (
                          <span className="text-muted-foreground">· {event.relatedCustomer.company}</span>
                        )}
                      </span>
                    }
                  />
                )}
                {event.relatedDeal && (
                  <DetailRow
                    icon={Briefcase}
                    label="Related Deal"
                    value={event.relatedDeal.title}
                  />
                )}
                {event.status && (
                  <DetailRow
                    icon={CheckCircle2}
                    label="Status"
                    value={
                      <span className="capitalize">
                        {String(event.status).toLowerCase().replace("_", " ")}
                      </span>
                    }
                  />
                )}
              </div>

              {event.description && (
                <div className="pt-4 border-t border-border/50">
                  <p className="crm-type-overline text-muted-foreground/70 mb-2">Notes</p>
                  <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap bg-muted/40 rounded-xl p-4 border border-border/40">
                    {event.description}
                  </p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-border/50 bg-muted/10 flex items-center justify-between gap-2">
              <div>
                {event.source === "task" && (
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/tasks" onClick={onClose}>
                      <ExternalLink className="w-3.5 h-3.5" />
                      View in Tasks
                    </Link>
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {event.source === "meeting" && (
                  <Button variant="default" size="sm" onClick={() => onEdit(event)}>
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={onClose}>
                  <X className="w-4 h-4" />
                  Close
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
