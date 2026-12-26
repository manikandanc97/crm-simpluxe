"use client"

import * as React from "react"
import { cn } from "@/shared/lib/utils"

const MOBILE_MEDIA_QUERY = "(max-width: 639.98px)"
const DISMISS_DISTANCE_PX = 88
const DISMISS_VELOCITY_PX_MS = 0.45
const MIN_FLICK_DISTANCE_PX = 32
const DRAG_ACTIVATION_PX = 4

const NO_SWIPE_SELECTOR = [
  "input",
  "textarea",
  "select",
  "[contenteditable='true']",
  "[role='slider']",
  "[data-radix-slider-thumb]",
  "canvas",
  "[data-no-swipe-close]",
].join(",")

function isMobileViewport(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

function isScrollableAtTop(
  target: EventTarget | null,
  boundary: HTMLElement
): boolean {
  let node = target instanceof HTMLElement ? target : null
  while (node && node !== boundary) {
    const style = window.getComputedStyle(node)
    const overflowY = style.overflowY
    const canScroll =
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight + 1
    if (canScroll && node.scrollTop > 0) {
      return false
    }
    node = node.parentElement
  }
  return boundary.scrollTop <= 0
}

function requestRadixClose(element: HTMLElement) {
  // Dispatch Escape so Radix runs its normal onOpenChange(false) path,
  // preserving guards such as isDirty (UnsavedWarning) and isDeleting.
  element.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    })
  )
}

export interface UseMobileSheetDragOptions {
  /** Whether swipe-to-close is enabled. Defaults to true. */
  enabled?: boolean
}

/**
 * Shared mobile-only (`< 640px`) drag-down-to-close controller for bottom
 * sheets (Dialog, AlertDialog, and bottom Sheet).
 *
 * - Strictly no-op on desktop/tablet viewports (`>= 640px`).
 * - Supports both touch AND mouse pointer drag on the grab handle
 *   (`[data-sheet-drag-handle]`) so it works on real phones and in DevTools
 *   responsive/mobile view.
 * - Also supports touch drag-down anywhere on the sheet body when all
 *   scrollable ancestors up to the sheet boundary are at `scrollTop === 0`.
 * - Ignores interactive drag controls (inputs, sliders, canvas,
 *   `[data-no-swipe-close]`).
 * - Closes through Radix's Escape/onOpenChange flow so unsaved-change prompts
 *   and destructive loading guards keep working identically.
 */
export function useMobileSheetDrag<T extends HTMLElement = HTMLDivElement>(
  options: UseMobileSheetDragOptions = {}
) {
  const { enabled = true } = options
  const contentRef = React.useRef<T | null>(null)
  const resetTimerRef = React.useRef<number | null>(null)

  const clearResetTimer = React.useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }
  }, [])

  React.useEffect(() => {
    if (!enabled) return
    const el = contentRef.current
    if (!el) return

    let active = false
    let dragging = false
    let startedOnHandle = false
    let activePointerId: number | null = null
    let startY = 0
    let startX = 0
    let startTime = 0
    let lastDeltaY = 0
    let lastTouchTarget: EventTarget | null = null

    const clearInlineStyles = () => {
      el.style.transform = ""
      el.style.transition = ""
      el.style.animation = ""
      el.style.willChange = ""
      el.removeAttribute("data-dragging")
    }

    const releaseCaptureSafe = (pointerId: number | null) => {
      if (pointerId === null) return
      try {
        if (el.hasPointerCapture(pointerId)) {
          el.releasePointerCapture(pointerId)
        }
      } catch {
        // Ignore capture release errors on detached elements
      }
    }

    const snapBack = () => {
      if (prefersReducedMotion()) {
        clearInlineStyles()
        return
      }
      el.style.animation = "none"
      el.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)"
      el.style.transform = "translate3d(0, 0, 0)"
      el.removeAttribute("data-dragging")
      clearResetTimer()
      resetTimerRef.current = window.setTimeout(() => {
        clearInlineStyles()
        resetTimerRef.current = null
      }, 240)
    }

    const startTracking = (
      clientX: number,
      clientY: number,
      target: EventTarget | null,
      pointerId: number | null,
      allowBodyDrag: boolean
    ) => {
      if (!isMobileViewport()) return false
      if (target instanceof HTMLElement && target.closest(NO_SWIPE_SELECTOR)) {
        return false
      }

      startedOnHandle =
        target instanceof HTMLElement &&
        Boolean(target.closest("[data-sheet-drag-handle]"))

      if (!startedOnHandle) {
        if (!allowBodyDrag || !isScrollableAtTop(target, el)) {
          return false
        }
      }

      clearResetTimer()
      el.style.transition = ""
      active = true
      dragging = false
      activePointerId = pointerId
      startY = clientY
      startX = clientX
      startTime = performance.now()
      lastDeltaY = 0
      lastTouchTarget = target
      return true
    }

    const moveTracking = (
      clientX: number,
      clientY: number,
      cancelable: boolean,
      preventDefault: () => void
    ) => {
      if (!active) return

      const deltaY = clientY - startY
      const deltaX = clientX - startX

      if (!dragging) {
        if (
          Math.abs(deltaY) < DRAG_ACTIVATION_PX &&
          Math.abs(deltaX) < DRAG_ACTIVATION_PX
        ) {
          return
        }
        // Horizontal gesture or upward drag (let native scroll handle it)
        if (deltaY <= 0 || Math.abs(deltaX) > Math.abs(deltaY)) {
          active = false
          releaseCaptureSafe(activePointerId)
          activePointerId = null
          return
        }
        if (!startedOnHandle && !isScrollableAtTop(lastTouchTarget, el)) {
          active = false
          releaseCaptureSafe(activePointerId)
          activePointerId = null
          return
        }
        dragging = true
        // Disable entrance keyframe animation so inline transform wins cleanly
        el.style.animation = "none"
        el.style.transition = "none"
        el.style.willChange = "transform"
        el.setAttribute("data-dragging", "true")
        if (activePointerId !== null) {
          try {
            el.setPointerCapture(activePointerId)
          } catch {
            // Pointer capture may fail in synthetic events; fallback listeners still run
          }
        }
      }

      if (cancelable) {
        preventDefault()
      }

      const clampedY = Math.max(0, deltaY)
      lastDeltaY = clampedY
      el.style.transform = `translate3d(0, ${clampedY}px, 0)`
    }

    const finishDrag = (cancelled: boolean) => {
      if (!active) return
      active = false
      releaseCaptureSafe(activePointerId)
      activePointerId = null

      if (!dragging) {
        lastDeltaY = 0
        return
      }

      dragging = false
      const elapsed = Math.max(1, performance.now() - startTime)
      const velocity = lastDeltaY / elapsed
      const shouldClose =
        !cancelled &&
        (lastDeltaY >= DISMISS_DISTANCE_PX ||
          (lastDeltaY >= MIN_FLICK_DISTANCE_PX &&
            velocity >= DISMISS_VELOCITY_PX_MS))

      lastDeltaY = 0

      if (shouldClose) {
        if (!prefersReducedMotion()) {
          el.style.animation = "none"
          el.style.transition = "transform 180ms cubic-bezier(0.32, 0.72, 0, 1)"
          el.style.transform = "translate3d(0, 100%, 0)"
        }
        requestRadixClose(el)
        // If closing was prevented (e.g. unsaved changes warning or isDeleting),
        // snap the sheet back to its resting position cleanly.
        clearResetTimer()
        resetTimerRef.current = window.setTimeout(() => {
          if (el.isConnected && el.getAttribute("data-state") === "open") {
            snapBack()
          } else {
            clearInlineStyles()
          }
          resetTimerRef.current = null
        }, 60)
      } else {
        snapBack()
      }
    }

    // Pointer Events: handles both real touch AND mouse drag on the handle
    // (including Chrome DevTools mobile responsive mode).
    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return
      const isTouch = e.pointerType === "touch"
      startTracking(e.clientX, e.clientY, e.target, e.pointerId, isTouch)
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return
      moveTracking(e.clientX, e.clientY, e.cancelable, () => e.preventDefault())
    }

    const handlePointerUp = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return
      finishDrag(false)
    }

    const handlePointerCancel = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return
      finishDrag(true)
    }

    // Non-passive touchmove guard: prevents mobile browsers from hijacking
    // the downward sheet drag for pull-to-refresh or background scrolling.
    const handleTouchMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 1) return
      if (dragging && e.cancelable) {
        e.preventDefault()
      }
    }

    el.addEventListener("pointerdown", handlePointerDown)
    el.addEventListener("pointermove", handlePointerMove)
    el.addEventListener("pointerup", handlePointerUp)
    el.addEventListener("pointercancel", handlePointerCancel)
    el.addEventListener("touchmove", handleTouchMove, { passive: false })

    return () => {
      clearResetTimer()
      releaseCaptureSafe(activePointerId)
      clearInlineStyles()
      el.removeEventListener("pointerdown", handlePointerDown)
      el.removeEventListener("pointermove", handlePointerMove)
      el.removeEventListener("pointerup", handlePointerUp)
      el.removeEventListener("pointercancel", handlePointerCancel)
      el.removeEventListener("touchmove", handleTouchMove)
    }
  }, [enabled, clearResetTimer])

  return { contentRef }
}

/**
 * Composes an internal ref with an optional forwarded ref.
 */
export function mergeRefs<T>(
  ...refs: Array<React.Ref<T> | undefined>
): React.RefCallback<T> {
  return (value: T | null) => {
    for (const ref of refs) {
      if (!ref) continue
      if (typeof ref === "function") {
        ref(value)
      } else {
        ;(ref as React.MutableRefObject<T | null>).current = value
      }
    }
  }
}

/**
 * Canonical mobile-only bottom sheet grab handle with a comfortable touch target.
 * Hidden on `sm:` (`>= 640px`) and above.
 */
export function MobileSheetHandle({ className }: { className?: string }) {
  return (
    <div
      data-sheet-drag-handle="true"
      aria-hidden="true"
      className={cn(
        "sm:hidden flex w-full shrink-0 items-center justify-center pt-3 pb-2.5 touch-none select-none cursor-grab active:cursor-grabbing",
        className
      )}
    >
      <span className="h-1.5 w-11 rounded-full bg-muted-foreground/35 transition-colors" />
    </div>
  )
}
