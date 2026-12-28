"use client";

import { useState } from "react";
import { ExternalLink, Sparkles, X } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

const DEFAULT_CONTACT_URL = "https://simpluxe.in/#contact";

function getContactUrl(): string {
  const raw = process.env.NEXT_PUBLIC_CONTACT_URL?.trim();
  if (!raw) return DEFAULT_CONTACT_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fall back to canonical Simpluxe contact URL
  }
  return DEFAULT_CONTACT_URL;
}

export function DemoModeBanner() {
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState(false);

  if (!user?.isDemoAccount || dismissed) {
    return null;
  }

  const contactUrl = getContactUrl();

  return (
    <div
      role="status"
      data-testid="demo-mode-banner"
      className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-primary/20 bg-primary/10 px-4 py-2 text-xs text-foreground"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles
          className="h-3.5 w-3.5 text-primary shrink-0"
          aria-hidden="true"
        />
        <Badge variant="secondary" className="hidden sm:inline-flex">
          Live Demo
        </Badge>
        <p className="truncate">
          Exploring with sample data. Want this CRM customized for your
          business?
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button
          asChild
          size="sm"
          variant="default"
          className="h-7 px-2.5 text-xs"
        >
          <a href={contactUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Contact Simpluxe
          </a>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label="Dismiss demo banner"
          onClick={() => setDismissed(true)}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
