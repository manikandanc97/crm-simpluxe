"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type PendingNavigation =
  | { type: "href"; href: string }
  | { type: "back" };

interface UseUnsavedChangesGuardOptions {
  /** Whether the form/page currently has unsaved edits. */
  isDirty: boolean;
}

const GUARD_STATE_KEY = "__simpluxeUnsavedGuard";

/**
 * Blocks in-app Next.js Link navigation and browser Back/Forward while a form
 * has unsaved changes, exposing modal state for `<UnsavedWarning />`.
 *
 * Pair with `useDirtyForm` (which already handles `beforeunload` for tab close
 * and full page refresh).
 */
export function useUnsavedChangesGuard({ isDirty }: UseUnsavedChangesGuardOptions) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  const isDirtyRef = useRef(isDirty);
  const allowLeaveRef = useRef(false);
  const guardPushedRef = useRef(false);
  const pendingRef = useRef<PendingNavigation | null>(null);

  useEffect(() => {
    isDirtyRef.current = isDirty;
    if (!isDirty) {
      allowLeaveRef.current = false;
      pendingRef.current = null;
    }
  }, [isDirty]);

  // Keep a single sentinel history entry while dirty so browser Back/Forward
  // can be intercepted cleanly in Next.js App Router.
  useEffect(() => {
    if (!isDirty || allowLeaveRef.current) return;
    if (!guardPushedRef.current && typeof window !== "undefined") {
      const currentState =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};
      if (!currentState[GUARD_STATE_KEY]) {
        window.history.pushState(
          { ...currentState, [GUARD_STATE_KEY]: true },
          "",
          window.location.href
        );
      }
      guardPushedRef.current = true;
    }
  }, [isDirty]);

  // Intercept in-app <a> clicks in the capture phase before Next.js Link handles them.
  useEffect(() => {
    if (!isDirty) return;

    const handleClick = (event: MouseEvent) => {
      if (!isDirtyRef.current || allowLeaveRef.current) return;
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      if (anchor.hasAttribute("download")) return;
      if (anchor.hasAttribute("data-bypass-unsaved-guard")) return;
      if (anchor.getAttribute("aria-disabled") === "true") return;
      if (anchor.target && anchor.target !== "_self") return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (nextUrl.protocol !== "http:" && nextUrl.protocol !== "https:") return;
      if (nextUrl.origin !== window.location.origin) return;

      const currentUrl = new URL(window.location.href);
      if (
        nextUrl.pathname === currentUrl.pathname &&
        nextUrl.search === currentUrl.search
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      pendingRef.current = {
        type: "href",
        href: `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
      };
      setIsOpen(true);
    };

    const handlePopState = () => {
      if (!isDirtyRef.current || allowLeaveRef.current) return;

      const currentState =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};
      window.history.pushState(
        { ...currentState, [GUARD_STATE_KEY]: true },
        "",
        window.location.href
      );
      guardPushedRef.current = true;
      pendingRef.current = { type: "back" };
      setIsOpen(true);
    };

    window.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("click", handleClick, true);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isDirty]);

  const requestNavigation = useCallback(
    (href: string) => {
      if (!isDirtyRef.current || allowLeaveRef.current) {
        router.push(href);
        return;
      }
      pendingRef.current = { type: "href", href };
      setIsOpen(true);
    },
    [router]
  );

  const allowNavigation = useCallback(() => {
    allowLeaveRef.current = true;
    guardPushedRef.current = false;
    pendingRef.current = null;
    setIsOpen(false);
  }, []);

  const cancelLeave = useCallback(() => {
    pendingRef.current = null;
    setIsOpen(false);
  }, []);

  const confirmLeave = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    allowLeaveRef.current = true;
    const hadGuardEntry = guardPushedRef.current;
    guardPushedRef.current = false;
    setIsOpen(false);

    if (pending?.type === "href") {
      router.push(pending.href);
      return;
    }

    if (pending?.type === "back") {
      window.history.go(hadGuardEntry ? -2 : -1);
    }
  }, [router]);

  return {
    isOpen,
    setIsOpen,
    requestNavigation,
    allowNavigation,
    confirmLeave,
    cancelLeave,
  };
}
