import {
  CheckCircle2,
  Clock,
  FileText,
  HelpCircle,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  UserCog,
  UserMinus,
  UserPlus,
} from "lucide-react";
import type { TimelineItem } from "@/shared/components/crm";
import type { TaskHistoryLog, TaskTimelineEvent, TaskType } from "@/shared/types/task";

export function buildTaskActivityItems(
  task: TaskType,
  historyData?: TaskHistoryLog[] | null
): TimelineItem[] {
  const activityItems: TimelineItem[] = [];

  if (historyData && historyData.length > 0) {
    historyData.forEach((log) => {
      if (log.action === "TASK_CREATED") {
        activityItems.push({
          id: log.id,
          title: "Task created",
          description: `Created by ${log.actor}.`,
          time: new Date(log.createdAt).toLocaleString(),
          type: "TASK",
          icon: Sparkles,
        });
      } else if (log.action === "TASK_ASSIGNED") {
        activityItems.push({
          id: log.id,
          title: "Task assigned",
          description: `Assigned to ${log.assignedTo || "Unknown"} by ${log.actor}.`,
          time: new Date(log.createdAt).toLocaleString(),
          type: "ASSIGNMENT",
          icon: UserPlus,
        });
      } else if (log.action === "TASK_REASSIGNED") {
        activityItems.push({
          id: log.id,
          title: "Task reassigned",
          description: `Reassigned from ${log.previousAssignee || "Unknown"} to ${log.assignedTo || "Unknown"} by ${log.actor}.`,
          time: new Date(log.createdAt).toLocaleString(),
          type: "ASSIGNMENT",
          icon: UserCog,
        });
      } else if (log.action === "TASK_UNASSIGNED") {
        activityItems.push({
          id: log.id,
          title: "Task unassigned",
          description: `Unassigned from ${log.previousAssignee || "Unknown"} by ${log.actor}.`,
          time: new Date(log.createdAt).toLocaleString(),
          type: "ASSIGNMENT",
          icon: UserMinus,
        });
      }
    });
  } else if (task.createdAt) {
    activityItems.push({
      id: `${task.id}-created`,
      title: "Task created",
      description: "Task was created.",
      time: new Date(task.createdAt).toLocaleString(),
      type: "TASK",
      icon: Sparkles,
    });
  }

  if (task.updatedAt && task.updatedAt !== task.createdAt) {
    activityItems.push({
      id: `${task.id}-updated`,
      title: "Task updated",
      description: "Task was recently modified.",
      time: new Date(task.updatedAt).toLocaleString(),
      type: "STATUS_CHANGE",
      icon: Clock,
    });
  }

  if (task.timelineEvents && task.timelineEvents.length > 0) {
    task.timelineEvents.forEach((event: TaskTimelineEvent) => {
      let icon = MessageSquare;
      let title = "Update";
      let eventType: TimelineItem["type"] = "NOTE";

      if (event.action === "NOTE") {
        icon = FileText;
        title = "Note";
        eventType = "NOTE";
      } else if (event.action === "QUESTION") {
        icon = HelpCircle;
        title = "Question";
        eventType = "CUSTOM";
      } else if (event.action === "BLOCKER_REPORTED") {
        icon = ShieldAlert;
        title = "Blocker Reported";
        eventType = "BLOCKER_REPORTED";
      } else if (event.action === "BLOCKER_RESOLVED") {
        icon = CheckCircle2;
        title = "Blocker Resolved";
        eventType = "BLOCKER_RESOLVED";
      } else if (event.action === "PROGRESS_UPDATED") {
        icon = CheckCircle2;
        title = "Progress Updated";
        eventType = "PROGRESS_UPDATED";
      } else if (event.action === "TASK_COMPLETED") {
        icon = Sparkles;
        title = "Completed";
        eventType = "TASK_COMPLETED";
      }

      activityItems.push({
        id: event.id,
        title,
        description: event.description,
        time: new Date(event.createdAt).toLocaleString(),
        type: eventType,
        icon,
      });
    });
  }

  activityItems.sort((a, b) => {
    if (a.time === "Now") return -1;
    if (b.time === "Now") return 1;
    return new Date(b.time).getTime() - new Date(a.time).getTime();
  });

  return activityItems;
}
