"use client";

import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BellDot, Check, Clock, Bell, Trash2, ArrowRight, Sparkles, ShieldAlert, UserPlus, Handshake, CheckCheck, ReceiptIndianRupee, CalendarDays, Settings } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { formatDistanceToNow, parseISO } from "date-fns";
import { m, AnimatePresence } from "framer-motion";
import {
  useNotifications,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
  useDeleteNotification,
} from "@/shared/hooks/use-dashboard";
import { AppIcon } from "@/shared/components/icons/app-icon";
import { Skeleton } from "@/shared/ui/skeleton";
import { EmptyState } from "@/shared/components/EmptyState";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

type Notification = {
  id: string;
  title: string;
  description: string;
  time: string | Date;
  read: boolean;
  type: string;
};

function safeFormatDistanceToNow(time: string | Date | number | null | undefined): string {
  if (!time) return "Recently";
  
  try {
    let dateObj: Date;

    if (time instanceof Date) {
      dateObj = time;
    } else if (typeof time === "number") {
      dateObj = new Date(time);
    } else if (typeof time === "string") {
      dateObj = parseISO(time);
      if (isNaN(dateObj.getTime())) {
        dateObj = new Date(time);
      }
      if (isNaN(dateObj.getTime())) {
        return time;
      }
    } else {
      return "Recently";
    }

    if (isNaN(dateObj.getTime())) {
      return "Recently";
    }

    return formatDistanceToNow(dateObj, { addSuffix: true }).replace(/^about\s+/, '');
  } catch {
    return typeof time === "string" ? time : "Recently";
  }
}

export default function NotificationPanel() {
  const router = useRouter();
  const { data, isPending: loading, isError, refetch } = useNotifications();
  const markReadMutation = useMarkNotificationRead();
  const markAllReadMutation = useMarkAllNotificationsRead();
  const deleteMutation = useDeleteNotification();

  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const rawNotifications = useMemo(() => {
    if (!data?.notifications) return [];
    return data.notifications;
  }, [data]);

  const notifications = useMemo(() => {
    if (filter === "unread") {
      return rawNotifications.filter((n) => !n.read);
    }
    return rawNotifications;
  }, [rawNotifications, filter]);

  const unreadCount = rawNotifications.filter((n) => !n.read).length;

  const markAllAsRead = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (unreadCount === 0) return;
    markAllReadMutation.mutate();
  };

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.read) {
      markReadMutation.mutate(notification.id);
    }
    setIsOpen(false);

    const type = notification.type?.toLowerCase() || "";
    if (type.includes("lead")) {
      router.push("/leads");
    } else if (type.includes("deal")) {
      router.push("/deals");
    } else if (type.includes("task")) {
      router.push("/tasks");
    } else if (type.includes("invoice") || type.includes("quote")) {
      router.push("/invoices");
    } else if (type.includes("meeting") || type.includes("calendar")) {
      router.push("/calendar");
    } else if (type.includes("security")) {
      router.push("/settings?section=security-privacy");
    } else {
      router.push("/notifications");
    }
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    deleteMutation.mutate(id);
  };

  const getIcon = (type: string) => {
    const t = type?.toLowerCase() || "";
    if (t.includes("lead")) return <AppIcon icon={UserPlus} name="userPlus" size={16} className="text-success" />;
    if (t.includes("deal")) return <AppIcon icon={Handshake} name="deals" size={16} className="text-blue-500" />;
    if (t.includes("task")) return <AppIcon icon={CheckCheck} name="tasks" size={16} className="text-amber-500" />;
    if (t.includes("invoice") || t.includes("quote")) return <AppIcon icon={ReceiptIndianRupee} name="invoices" size={16} className="text-violet-500" />;
    if (t.includes("ai")) return <AppIcon name="ai" icon={Sparkles} size={16} className="text-purple-500" />;
    if (t.includes("security")) return <AppIcon name="security" icon={ShieldAlert} size={16} className="text-rose-500" />;
    if (t.includes("meeting") || t.includes("calendar")) return <AppIcon icon={CalendarDays} name="calendar" size={16} className="text-teal-500" />;
    return <AppIcon name="notifications" icon={Bell} size={16} className="text-primary" />;
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative flex items-center justify-center size-9 rounded-xl border border-amber-500/25 bg-amber-500/10 hover:bg-amber-500/18 hover:border-amber-500/40 data-[state=open]:bg-amber-500/20 data-[state=open]:border-amber-500/45 text-amber-600 hover:text-amber-700 shadow-xs transition-all duration-150 group outline-none focus-visible:ring-2 focus-visible:ring-amber-500/30 cursor-pointer"
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        >
          <AppIcon 
            icon={unreadCount > 0 ? BellDot : Bell}
            name="notifications" 
            size={17} 
            className="transition-transform duration-300 group-hover:rotate-[14deg] group-hover:scale-110" 
          />
          {unreadCount > 0 && (
            <span className="-top-1 -right-1 absolute flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none ring-2 ring-background shadow-sm">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-50" />
              <span className="relative">{unreadCount > 9 ? "9+" : unreadCount}</span>
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-84 sm:w-[400px] rounded-2xl p-0 border border-border/75 bg-popover shadow-[0_12px_32px_-6px_rgba(0,0,0,0.08),0_4px_12px_-2px_rgba(0,0,0,0.04)] overflow-hidden"align="end"sideOffset={8}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-[radial-gradient(ellipse_at_top_right,color-mix(in_srgb,var(--primary)_5.5%,transparent)_0%,transparent_55%),radial-gradient(ellipse_at_bottom_left,color-mix(in_srgb,#ef4444_3.5%,transparent)_0%,transparent_45%)]">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-sm tracking-tight text-foreground">Notifications</h3>
            {unreadCount > 0 && (
              <Badge variant="default" className="crm-type-overline font-black tracking-wider">
                {unreadCount} New
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="xs"
              onClick={markAllAsRead}
              disabled={markAllReadMutation.isPending || unreadCount === 0}
              className="h-auto px-1 py-0.5 crm-type-overline font-black text-muted-foreground hover:text-primary hover:bg-transparent tracking-widest gap-1"
            >
              <Check className="w-3 h-3" />
              Mark all read
            </Button>
          </div>
        </div>

        {/* Quick Filter Tabs */}
        <div className="flex items-center gap-1 px-4 py-1.5 border-b border-border/30 bg-muted/20">
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setFilter("all")}
            className={`h-auto px-2.5 py-1 rounded-md crm-type-caption font-semibold transition-colors ${
              filter === "all" ? "bg-background hover:bg-background text-foreground shadow-xs font-bold" : "text-muted-foreground hover:text-foreground hover:bg-transparent"
            }`}
          >
            <Bell aria-hidden="true" />
            All ({rawNotifications.length})
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setFilter("unread")}
            className={`h-auto px-2.5 py-1 rounded-md crm-type-caption font-semibold transition-colors ${
              filter === "unread" ? "bg-background hover:bg-background text-primary shadow-xs font-bold" : "text-muted-foreground hover:text-foreground hover:bg-transparent"
            }`}
          >
            <BellDot aria-hidden="true" />
            Unread ({unreadCount})
          </Button>
        </div>
        
        {/* Notification Items List */}
        <div className="max-h-[380px] overflow-y-auto custom-scrollbar divide-y divide-border/20">
          {loading ? (
            <div className="p-4 space-y-3.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3 items-center">
                  <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError && !data ? (
            <PageErrorState title="Could not load notifications" onRetry={() => void refetch()} className="min-h-0 p-2" />
          ) : (
            <AnimatePresence initial={false}>
              {notifications.length > 0 ? (
                notifications.map((notification) => (
                  <m.div
                    key={notification.id}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 6 }}
                    className={`group relative flex items-start gap-3.5 p-3.5 hover:bg-muted/50 transition-colors cursor-pointer ${
                      !notification.read ? "bg-primary/[0.03]" : ""
                    }`}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    {!notification.read && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-7 bg-primary rounded-r-full shadow-[0_0_8px_var(--primary)]" />
                    )}
                    <div className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs border border-border/50 ${!notification.read ? 'bg-background' : 'bg-muted/70'}`}>
                      {getIcon(notification.type)}
                    </div>
                    <div className="flex-1 min-w-0 pr-1">
                      <div className="flex items-center justify-between mb-0.5">
                        <p className={`text-xs sm:text-sm tracking-tight truncate ${!notification.read ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'}`}>
                          {notification.title}
                        </p>
                        <span className="crm-type-overline normal-case tracking-normal font-medium text-muted-foreground whitespace-nowrap flex items-center gap-1 shrink-0 ml-2">
                          <Clock className="w-2.5 h-2.5 text-muted-foreground/60" />
                          {safeFormatDistanceToNow(notification.time)}
                        </span>
                      </div>
                      <p className="crm-type-caption text-muted-foreground leading-relaxed line-clamp-2">
                        {notification.description}
                      </p>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={(e) => handleDelete(e, notification.id)}
                      className="size-6 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive shrink-0 self-center"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </m.div>
                ))
              ) : (
                <EmptyState 
                  icon={Bell}
                  title="All caught up"
                  size="sm"
                />
              )}
            </AnimatePresence>
          )}
        </div>
        
        {/* Footer */}
        <div className="p-2.5 border-t border-border/50 bg-muted/30 flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setIsOpen(false);
              router.push("/settings?section=notifications");
            }}
            className="h-auto crm-type-overline text-muted-foreground hover:text-foreground hover:bg-transparent tracking-wider px-2 py-1.5"
          >
            <Settings className="w-3 h-3" />
            Settings
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setIsOpen(false);
              router.push("/notifications");
            }}
            className="flex-1 h-auto py-1.5 px-3 rounded-lg crm-type-overline font-black tracking-[0.15em] shadow-xs gap-1.5"
          >
            <span>View All Notifications</span>
            <ArrowRight className="w-3 h-3 text-primary" />
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
