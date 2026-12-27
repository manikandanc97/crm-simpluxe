"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-success" />,
        info: <InfoIcon className="size-4 text-info" />,
        warning: <TriangleAlertIcon className="size-4 text-warning" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin text-primary" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius-xl)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "cn-toast !bg-popover !text-popover-foreground !border !border-border !shadow-elevated !rounded-xl font-sans",
          title: "!text-sm !font-semibold !text-foreground",
          description: "!text-xs !text-muted-foreground",
          closeButton:
            "!bg-popover !border-border !text-muted-foreground hover:!text-foreground hover:!bg-muted",
          actionButton:
            "!bg-primary !text-primary-foreground !rounded-md !text-xs !font-medium",
          cancelButton:
            "!bg-muted !text-muted-foreground !rounded-md !text-xs !font-medium",
          success: "!border-success/30 !bg-popover",
          error: "!border-destructive/30 !bg-popover",
          warning: "!border-warning/35 !bg-popover",
          info: "!border-info/30 !bg-popover",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };











