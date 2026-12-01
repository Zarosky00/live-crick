"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2, X } from "lucide-react";
import { useIsClient } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

/** Matches the longest close transition in globals.css (.pc-sheet). */
const EXIT_MS = 320;
const DESKTOP_QUERY = "(min-width: 40rem)";
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Shared across every open sheet so stacked sheets don't fight over body scroll or Escape.
let scrollLocks = 0;
let savedOverflow = "";
const openStack: string[] = [];

function lockScroll() {
  if (scrollLocks === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  scrollLocks += 1;
}

function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) document.body.style.overflow = savedOverflow;
}

interface Frame {
  top: number;
  height: number;
  /** The visible area is much shorter than the layout viewport: an on-screen keyboard is up. */
  keyboard: boolean;
}

/**
 * The part of the screen that is actually visible. It shrinks when the
 * on-screen keyboard opens, so a sheet sized to it never slides under the
 * keyboard or off the top of a short phone.
 */
function useVisibleFrame(active: boolean): Frame | null {
  const [frame, setFrame] = useState<Frame | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const top = Math.max(0, Math.round(viewport.offsetTop));
        const height = Math.round(viewport.height);
        const keyboard = window.innerHeight - height > 120;
        setFrame((prev) =>
          prev && prev.top === top && prev.height === height && prev.keyboard === keyboard ? prev : { top, height, keyboard },
        );
      });
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(raf);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [active]);

  return active ? frame : null;
}

const SIZES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
} as const;

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** Small label above the title. */
  eyebrow?: ReactNode;
  /** Leading icon in the header. */
  icon?: ReactNode;
  children: ReactNode;
  /** Pinned below the scrollable body, above the home indicator. */
  footer?: ReactNode;
  /** Show the expand control and allow dragging up to full screen. */
  expandable?: boolean;
  size?: keyof typeof SIZES;
  className?: string;
  bodyClassName?: string;
}

interface DragState {
  pointerId: number;
  startY: number;
  lastY: number;
  lastT: number;
  velocity: number;
  dy: number;
}

/**
 * Bottom sheet on phones (drag the handle down to close, up to expand),
 * centred modal from the `sm` breakpoint. Rendered in a portal so sticky or
 * blurred ancestors can't trap it.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  eyebrow,
  icon,
  children,
  footer,
  expandable = true,
  size = "md",
  className,
  bodyClassName,
}: SheetProps) {
  const isClient = useIsClient();
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const onCloseRef = useRef(onClose);

  const [rendered, setRendered] = useState(open);
  const [expanded, setExpanded] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setRendered(true);
      setExpanded(false);
    }
  }

  const frame = useVisibleFrame(open);
  const frameHeight = frame?.height ?? null;

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Keep the panel mounted until its exit transition has played.
  useEffect(() => {
    if (open || !rendered) return;
    const timer = setTimeout(() => setRendered(false), EXIT_MS);
    return () => clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    lockScroll();
    openStack.push(id);
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frameId = requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && openStack[openStack.length - 1] === id) {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frameId);
      document.removeEventListener("keydown", onKey);
      const index = openStack.lastIndexOf(id);
      if (index !== -1) openStack.splice(index, 1);
      unlockScroll();
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, [open, id]);

  // When the keyboard shrinks the sheet, keep the focused field visible inside the body.
  useEffect(() => {
    const body = bodyRef.current;
    const field = document.activeElement;
    if (frameHeight === null || !body || !(field instanceof HTMLElement) || !body.contains(field)) return;
    if (!field.matches("input, textarea, select")) return;
    const f = field.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    if (f.bottom > b.bottom - 12) body.scrollTop += f.bottom - b.bottom + 12;
    else if (f.top < b.top + 12) body.scrollTop -= b.top + 12 - f.top;
  }, [frameHeight]);

  if (!isClient || !rendered) return null;

  const state = open ? "open" : "closed";

  const trapFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab" || !panelRef.current) return;
    const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (node) => node.offsetParent !== null,
    );
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!open || (event.pointerType === "mouse" && event.button !== 0)) return;
    if (window.matchMedia(DESKTOP_QUERY).matches) return;
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea")) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
      dy: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const panel = panelRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !panel) return;
    const elapsed = Math.max(1, event.timeStamp - drag.lastT);
    drag.velocity = (event.clientY - drag.lastY) / elapsed;
    drag.lastY = event.clientY;
    drag.lastT = event.timeStamp;
    drag.dy = event.clientY - drag.startY;
    // Follow the finger downwards; resist upwards so the sheet never detaches.
    const offset = drag.dy >= 0 ? drag.dy : Math.max(-28, drag.dy * (expandable && !expanded ? 0.3 : 0.12));
    panel.style.transition = "none";
    panel.style.transform = `translateY(${offset}px)`;
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const panel = panelRef.current;
    if (panel) {
      panel.style.transition = "";
      panel.style.transform = "";
    }
    if (cancelled) return;
    const flungDown = drag.velocity > 0.55 && drag.dy > 16;
    const flungUp = drag.velocity < -0.55 && drag.dy < -8;
    if (drag.dy > 110 || flungDown) {
      if (expanded) setExpanded(false);
      else onClose();
    } else if (expandable && !expanded && (drag.dy < -48 || flungUp)) {
      setExpanded(true);
    }
  };

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-80 flex items-end justify-center sm:items-center sm:p-6",
        !open && "pointer-events-none",
      )}
      style={frame ? { top: frame.top, height: frame.height, bottom: "auto" } : undefined}
    >
      <div
        aria-hidden
        data-state={state}
        className="pc-backdrop absolute inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        data-state={state}
        data-expanded={expanded}
        onKeyDown={trapFocus}
        className={cn(
          "pc-sheet relative flex w-full min-w-0 flex-col outline-none",
          "rounded-t-[1.75rem] border border-b-0 border-line-strong bg-panel-2",
          "shadow-[0_-24px_60px_-24px_rgb(0_0_0/0.85)] sm:rounded-3xl sm:border-b sm:shadow-[0_32px_80px_-24px_rgb(0_0_0/0.9)]",
          expanded ? "sm:max-w-3xl" : SIZES[size],
          className,
        )}
      >
        {/* Skirt: keeps the gap under the sheet filled while it rubber-bands upwards. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-full h-24 bg-panel-2 sm:hidden" />

        <div
          className="relative shrink-0 cursor-grab touch-none select-none px-5 pb-3 pt-2 active:cursor-grabbing sm:cursor-auto sm:px-6 sm:pt-5"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => endDrag(event, false)}
          onPointerCancel={(event) => endDrag(event, true)}
        >
          <div aria-hidden className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-white/15 sm:hidden" />
          <div className="flex items-center gap-3">
            {icon ? (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/5 ring-1 ring-inset ring-line">
                {icon}
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              {eyebrow ? <div className="eyebrow mb-0.5 truncate">{eyebrow}</div> : null}
              <h2 id={titleId} className="text-base font-semibold leading-snug tracking-tight text-white">
                {title}
              </h2>
              {description ? (
                <div id={descriptionId} className="mt-0.5 text-[13px] leading-relaxed text-zinc-400">
                  {description}
                </div>
              ) : null}
            </div>
            <div className="-mr-2 flex shrink-0 items-center self-start">
              {expandable ? (
                <button
                  type="button"
                  onClick={() => setExpanded((value) => !value)}
                  aria-label={expanded ? "Collapse panel" : "Expand panel"}
                  aria-pressed={expanded}
                  className="pressable flex size-9 items-center justify-center rounded-full text-zinc-500 hover:bg-white/5 hover:text-white"
                >
                  {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="pressable flex size-9 items-center justify-center rounded-full text-zinc-500 hover:bg-white/5 hover:text-white"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>
        </div>

        <div
          ref={bodyRef}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6",
            footer ? "pb-4" : frame?.keyboard ? "pb-4" : "pb-[max(1.5rem,var(--safe-bottom))] sm:pb-6",
            bodyClassName,
          )}
        >
          {children}
        </div>

        {footer ? (
          <div
            className={cn(
              "shrink-0 border-t border-line bg-panel-2 px-5 pt-3 sm:rounded-b-3xl sm:px-6 sm:pb-5",
              // The home indicator sits under the keyboard while it is up.
              frame?.keyboard ? "pb-3" : "pb-[max(0.875rem,var(--safe-bottom))]",
            )}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
