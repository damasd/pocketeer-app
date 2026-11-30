"use client";

import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";

/** Drag past this (px), or flick down faster than FLICK (px/ms), and the sheet closes. */
const CLOSE_AT = 110;
const FLICK = 0.6;
/** Finger travel before a touch counts as a drag (taps stay taps). */
const SLOP = 8;
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
/** Closing slide; the backdrop fades over the same time (.sheet-closing in globals.css). */
const DISMISS_MS = 220;
/** Log sheet growing out of the + button (pop, stretch past, settle), and shrinking back into it. */
const MORPH_MS = 560;
/** How far the opening shape goes past the sheet before settling back (px). */
const OVERSHOOT_TOP = 28;
const OVERSHOOT_SIDE = 6;
const MORPH_OUT_MS = 460;
/** Log sheet sliding to a new height (switching to Saving and back). */
const HEIGHT_MS = 300;
/** Before shrinking, the closing sheet lifts this far past its place (px). */
const CLOSE_LIFT_TOP = 16;
const CLOSE_LIFT_SIDE = 4;
/** After a drag down, the rest of the way into the circle goes slowly. */
const MORPH_OUT_SLOW_MS = 620;
/** Pull this far (px) and a Log sheet has shrunk as far as a drag takes it (60% of the way to the circle). */
const DRAG_FULL = 360;
const DRAG_REACH = 0.6;
/** Dispatch on a sheet's <dialog> to close it with the slide: `dialog.dispatchEvent(new Event(DISMISS_EVENT))`. */
export const DISMISS_EVENT = "sheet-dismiss";

// ---- Page behind an open sheet stays still. iPhone Safari keeps scrolling the page under a
// modal <dialog>, so the body is pinned in place while any sheet is open and put back after.
let locks = 0;
let savedY = 0;
function lockPage() {
  if (locks++ > 0) return;
  savedY = window.scrollY;
  const b = document.body.style;
  b.position = "fixed";
  b.top = `-${savedY}px`;
  b.left = "0";
  b.right = "0";
  document.documentElement.style.overflow = "hidden";
}
function unlockPage() {
  if (--locks > 0) return;
  const b = document.body.style;
  b.position = b.top = b.left = b.right = "";
  document.documentElement.style.overflow = "";
  window.scrollTo(0, savedY);
}

/** Slide a sheet down and fade its backdrop, then close it (X, backdrop, Escape, a drag past the line). */
function slideClose(d: HTMLDialogElement | null, dragged?: { radius: number }) {
  if (!d || !d.open || d.classList.contains("sheet-closing")) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return d.close();
  // A sheet that grew out of a button (the Log +) shrinks back into it.
  const home = origins.get(d)?.current?.getBoundingClientRect();
  if (home && home.width > 0) return morphOut(d, home, dragged);
  d.classList.add("sheet-closing");
  d.style.transition = `transform ${DISMISS_MS}ms ${EASE}`;
  d.style.transform = "translateY(100%)";
  setTimeout(() => {
    d.close();
    d.classList.remove("sheet-closing");
  }, DISMISS_MS);
}

/** The morph running on a sheet, so closing can stop it. */
const morphs = new WeakMap<HTMLDialogElement, Animation>();
/** The button a sheet grows out of and shrinks back into (Sheet's `origin`). */
const origins = new WeakMap<HTMLDialogElement, RefObject<HTMLElement | null>>();

/** Colours for the morph: the button's and the sheet's, in the current theme. */
function morphColours() {
  const css = getComputedStyle(document.documentElement);
  return {
    accent: css.getPropertyValue("--color-accent").trim() || "#FFBC01",
    card: css.getPropertyValue("--color-card").trim() || "#FFFFFF",
  };
}
const boxAt = (r: DOMRect, radius: string, bg: string) => ({
  left: `${r.left}px`,
  top: `${r.top}px`,
  width: `${r.width}px`,
  height: `${r.height}px`,
  borderRadius: radius,
  backgroundColor: bg,
});

/**
 * Close by shrinking back into `to` (the + button): the content goes, the sheet's shape narrows
 * into the circle while its colour turns back to amber, lands with a small settle, then closes.
 */
function morphOut(d: HTMLDialogElement, to: DOMRect, dragged?: { radius: number }) {
  // Closed while still growing: stop the grow and shrink from wherever the sheet is now.
  const growing = d.querySelector<HTMLElement>(".sheet-blob");
  const from = growing ? growing.getBoundingClientRect() : d.getBoundingClientRect(); // includes a drag in progress
  morphs.get(d)?.cancel();
  d.querySelectorAll(".sheet-blob").forEach((b) => b.remove());
  const { accent, card } = morphColours();
  d.style.transition = "none";
  d.style.transform = ""; // a fixed child must sit in the viewport, not in a moved dialog
  d.classList.add("sheet-morphing", "sheet-closing");
  const blob = document.createElement("div");
  blob.className = "sheet-blob";
  d.appendChild(blob);
  const round = `${to.height / 2}px`;
  const shrink = blob.animate(
    [
      // From a drag the sheet is already part-shrunk and rounded all round; it carries on from there.
      // Otherwise it first lifts a little past its place (the open's overshoot, in reverse).
      ...(dragged
        ? [{ ...boxAt(from, `${dragged.radius}px`, card), transform: "scale(1)", easing: "cubic-bezier(0.4, 0, 0.2, 1)" }]
        : [
            { ...boxAt(from, "24px 24px 0 0", card), transform: "scale(1)", easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
            {
              ...boxAt(new DOMRect(from.x - CLOSE_LIFT_SIDE, from.y - CLOSE_LIFT_TOP, from.width + 2 * CLOSE_LIFT_SIDE, from.height + CLOSE_LIFT_TOP), "28px 28px 0 0", card),
              transform: "scale(1)",
              offset: 0.18,
              easing: "cubic-bezier(0.5, 0, 0.3, 1)",
            },
          ]),
      // Into the circle at full size, a dip smaller, then it settles back to the button's size.
      { ...boxAt(to, round, accent), transform: "scale(1)", offset: 0.68, easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
      { ...boxAt(to, round, accent), transform: "scale(0.86)", offset: 0.85, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
      { ...boxAt(to, round, accent), transform: "scale(1)" },
    ],
    { duration: dragged ? MORPH_OUT_SLOW_MS : MORPH_OUT_MS, fill: "forwards" },
  );
  d.style.borderRadius = "";
  morphs.set(d, shrink);
  shrink.onfinish = () => {
    if (morphs.get(d) !== shrink) return;
    morphs.delete(d);
    if (d.open) d.close(); // onClose clears the copy and the classes
    else clearMorph(d);
  };
}

/**
 * Open by growing out of `from` (the Log + button): a copy of the button pops, then stretches into
 * the sheet's place while its colour turns from amber to the sheet's, and hands over to the sheet.
 */
function morphIn(d: HTMLDialogElement, from: DOMRect) {
  const to = d.getBoundingClientRect();
  const { accent, card } = morphColours();
  const blob = document.createElement("div");
  blob.className = "sheet-blob";
  d.appendChild(blob);
  const box = boxAt;
  const round = `${from.height / 2}px`;
  const past = new DOMRect(to.x - OVERSHOOT_SIDE, to.y - OVERSHOOT_TOP, to.width + 2 * OVERSHOOT_SIDE, to.height + OVERSHOOT_TOP);
  const grow = blob.animate(
    [
      { ...box(from, round, accent), transform: "scale(1)", easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
      { ...box(from, round, accent), transform: "scale(1.14)", offset: 0.15, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      // Overshoot: a little taller than the sheet and past the screen's sides, then it settles back.
      { ...box(past, "28px 28px 0 0", card), transform: "scale(1)", offset: 0.7, easing: "cubic-bezier(0.45, 0, 0.25, 1)" },
      { ...box(to, "24px 24px 0 0", card), transform: "scale(1)" },
    ],
    { duration: MORPH_MS, fill: "forwards" },
  );
  morphs.set(d, grow);
  grow.onfinish = () => {
    if (morphs.get(d) !== grow) return; // replaced by a close
    morphs.delete(d);
    if (!d.open) return;
    // Keep the usual slide-up entrance from playing now that the sheet is already in place
    // (inline, so it beats the .sheet[open] animation; cleared again on close).
    d.style.animation = "none";
    d.classList.remove("sheet-morphing");
    (d.firstElementChild as HTMLElement | null)?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
    blob.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }).onfinish = () => blob.remove();
  };
}

/** Remove a morph that hasn't finished (sheet closed mid-way). */
function clearMorph(d: HTMLDialogElement) {
  morphs.get(d)?.cancel();
  morphs.delete(d);
  d.querySelectorAll(".sheet-blob").forEach((b) => b.remove());
  d.classList.remove("sheet-morphing", "sheet-closing");
  d.style.animation = "";
  d.style.borderRadius = "";
  d.style.transformOrigin = "";
}

/** The part under `el` that can scroll vertically (inside the sheet), if any. */
function scrollerOf(el: Element | null, sheet: HTMLElement): HTMLElement | null {
  for (let n = el as HTMLElement | null; n && n !== sheet; n = n.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return sheet.scrollHeight > sheet.clientHeight + 1 ? sheet : null;
}

/**
 * Bottom sheet on a native <dialog>: Escape, focus trap and an inert page come free.
 * Controlled by `open`; calls onClose when dismissed: drag the sheet down anywhere (a part that
 * scrolls first scrolls back to its top), tap the backdrop, or press Escape. Screen readers also
 * get a Close button.
 */
export function Sheet({
  open,
  onClose,
  title,
  tall = false,
  hideTitle = false,
  closeButton = false,
  origin,
  smoothHeight = false,
  leading,
  heading,
  actions,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Fixed 92% height, content fills it (Log sheet with the keypad at the bottom). */
  tall?: boolean;
  /** Only the handle shows; the title is still read out (Log sheet starts with its type switch). */
  hideTitle?: boolean;
  /** A visible ✕ on the left of the title (Log transaction). */
  closeButton?: boolean;
  /** The element the sheet grows out of when it opens (the Log + button). Without it the sheet slides up. */
  origin?: RefObject<HTMLElement | null>;
  /** When the content grows or shrinks (Log: switching to Saving adds rows), the sheet's top edge
   *  slides to the new height instead of jumping. */
  smoothHeight?: boolean;
  /** Replaces the X on the left of the title and must close the sheet itself (Log: X or back). */
  leading?: ReactNode;
  /** What the title bar shows in place of `title` (Log: "Enter an amount" while typing). */
  heading?: ReactNode;
  /** Buttons on the right of the title (Log transaction: voice and receipt). */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const toolbar = closeButton || leading !== undefined || actions !== undefined;
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ id: number; y: number; t: number; dy: number; v: number } | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.style.transform = "";
      d.style.transition = "";
      clearMorph(d);
      const from = origin?.current?.getBoundingClientRect();
      const morph = from && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Morphing: the sheet opens see-through (no slide), and the copy of the button grows into it.
      if (morph) d.classList.add("sheet-morphing");
      d.showModal();
      // A child can ask for first focus (the Log sheet focuses the amount).
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
      if (morph) morphIn(d, from);
    }
    if (!open && d.open) d.close();
  }, [open, origin]);

  // Smooth height: animate the sheet from its old height to the new one whenever its content
  // changes size. Skipped while it's morphing, being dragged or closing, and with Reduce Motion.
  useEffect(() => {
    const d = ref.current;
    const inner = d?.firstElementChild as HTMLElement | null;
    if (!open || !smoothHeight || !d || !inner) return;
    const target = () => Math.min(inner.offsetHeight, parseFloat(getComputedStyle(d).maxHeight) || Infinity);
    let last = target();
    let resize: Animation | null = null;
    const ro = new ResizeObserver(() => {
      const next = target();
      const busy =
        d.classList.contains("sheet-morphing") ||
        d.classList.contains("sheet-closing") ||
        d.style.transform !== "" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (Math.abs(next - last) > 2 && !busy) {
        // The sheet has already jumped to its new size by now: start from the old one, or from what
        // is on screen if a previous resize is still running.
        const from = resize?.playState === "running" ? d.getBoundingClientRect().height : last;
        resize?.cancel();
        resize = d.animate([{ height: `${from}px` }, { height: `${next}px` }], { duration: HEIGHT_MS, easing: EASE });
      }
      last = next;
    });
    ro.observe(inner);
    return () => {
      ro.disconnect();
      resize?.cancel();
    };
  }, [open, smoothHeight]);

  // Remember the origin so every way of closing (X, backdrop, Escape, a drag) can shrink into it.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (origin) origins.set(d, origin);
    else origins.delete(d);
  }, [origin]);

  // Freeze the page behind while open.
  useEffect(() => {
    if (!open) return;
    lockPage();
    return unlockPage;
  }, [open]);

  const dismiss = () => slideClose(ref.current);

  // Something outside this component (the Log sheet's own ✕) asks to close: same animation.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onDismiss = () => slideClose(d);
    d.addEventListener(DISMISS_EVENT, onDismiss);
    return () => d.removeEventListener(DISMISS_EVENT, onDismiss);
  }, []);

  /** Let go: carry on down and close, or settle back. */
  // A Log sheet (one with an origin) doesn't slide while dragged: it shrinks toward the + circle,
  // following the finger. dragShape holds the sheet's resting box and how far it has shrunk.
  const dragShape = useRef<{ base: DOMRect; radius: number } | null>(null);
  function finish(dy: number, v: number) {
    const d = ref.current;
    if (!d) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shape = dragShape.current;
    dragShape.current = null;
    if (dy > CLOSE_AT || v > FLICK) {
      slideClose(d, shape ? { radius: shape.radius } : undefined);
    } else {
      d.style.transition = reduce ? "none" : `transform 260ms ${EASE}, border-radius 260ms ${EASE}`;
      d.style.transform = "";
      d.style.borderRadius = "";
    }
  }
  function follow(dy: number) {
    const d = ref.current;
    if (!d) return;
    d.style.transition = "none";
    const home = origins.get(d)?.current?.getBoundingClientRect();
    if (!home || home.width === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      d.style.transform = `translateY(${dy}px)`;
      return;
    }
    if (!dragShape.current) {
      d.style.transform = "";
      dragShape.current = { base: d.getBoundingClientRect(), radius: 24 };
    }
    const r = dragShape.current.base;
    const q = Math.min(1, dy / DRAG_FULL) * DRAG_REACH; // how far toward the circle
    const scale = 1 + (home.width / r.width - 1) * q;
    const tx = (home.left + home.width / 2 - (r.left + r.width / 2)) * q;
    const ty = (home.top + home.height / 2 - (r.top + r.height / 2)) * q;
    const radius = 24 + 120 * q; // corners round off as it shrinks (before the scale)
    d.style.transformOrigin = "50% 50%";
    d.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    d.style.borderRadius = `${radius}px`;
    dragShape.current.radius = radius * scale; // as seen on screen
  }

  // ---- Touch: drag down anywhere on the sheet to dismiss it. Starting on a part that is scrolled
  // down, the finger scrolls it first; sideways swipes (category chips) are left alone.
  useEffect(() => {
    const d = ref.current;
    if (!d || !open) return;
    let g: { x: number; y: number; t: number; scroller: HTMLElement | null; dragging: boolean; dy: number; v: number } | null = null;
    let swallowClick = false;

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return (g = null);
      const t = e.touches[0];
      g = { x: t.clientX, y: t.clientY, t: e.timeStamp, scroller: scrollerOf(e.target as Element, d), dragging: false, dy: 0, v: 0 };
    };
    const onMove = (e: TouchEvent) => {
      if (!g) return;
      const t = e.touches[0];
      if (!g.dragging) {
        const dx = t.clientX - g.x;
        const dy = t.clientY - g.y;
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        // Sideways, upwards, or a part that can still scroll up: not ours.
        if (Math.abs(dx) > Math.abs(dy) || dy < 0 || (g.scroller && g.scroller.scrollTop > 0)) {
          g = null;
          return;
        }
        g.dragging = true;
        g.y = t.clientY;
        g.t = e.timeStamp;
      }
      e.preventDefault(); // the sheet moves, nothing scrolls
      const dy = Math.max(0, t.clientY - g.y);
      g.v = (dy - g.dy) / Math.max(1, e.timeStamp - g.t);
      g.dy = dy;
      g.t = e.timeStamp;
      follow(dy);
    };
    const onEnd = () => {
      if (g?.dragging) {
        swallowClick = true;
        setTimeout(() => (swallowClick = false), 0);
        finish(g.dy, g.v);
      }
      g = null;
    };
    // A drag is not a tap on whatever it started on.
    const onClick = (e: MouseEvent) => {
      if (!swallowClick) return;
      e.preventDefault();
      e.stopPropagation();
    };

    d.addEventListener("touchstart", onStart, { passive: true });
    d.addEventListener("touchmove", onMove, { passive: false });
    d.addEventListener("touchend", onEnd);
    d.addEventListener("touchcancel", onEnd);
    d.addEventListener("click", onClick, true);
    return () => {
      d.removeEventListener("touchstart", onStart);
      d.removeEventListener("touchmove", onMove);
      d.removeEventListener("touchend", onEnd);
      d.removeEventListener("touchcancel", onEnd);
      d.removeEventListener("click", onClick, true);
    };
  }, [open]);

  // ---- Mouse (laptop): drag the handle / title bar. Touch is handled above.
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" || (e.pointerType === "mouse" && e.button !== 0)) return;
    if ((e.target as Element).closest("button")) return; // buttons in the title bar stay clickable
    drag.current = { id: e.pointerId, y: e.clientY, t: e.timeStamp, dy: 0, v: 0 };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // pointer already gone
    }
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const dy = Math.max(0, e.clientY - g.y); // only downwards
    g.v = (dy - g.dy) / Math.max(1, e.timeStamp - g.t);
    g.dy = dy;
    g.t = e.timeStamp;
    follow(dy);
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    drag.current = null;
    finish(g.dy, g.v);
  };

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={tall ? "sheet sheet-tall" : "sheet"}
      onClose={(e) => {
        clearMorph(e.currentTarget);
        onClose();
      }}
      onCancel={(e) => {
        // Escape: slide away instead of vanishing.
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className={`flex flex-col gap-4 px-5 pb-[max(24px,env(safe-area-inset-bottom))] ${tall ? "h-full min-h-0" : ""}`}>
        {/* Handle; on a laptop, grab here and pull down to close. */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className={`-mx-5 flex cursor-grab touch-none flex-col items-center gap-3 px-5 pt-2.5 select-none active:cursor-grabbing ${hideTitle ? "-mb-1 pb-3" : ""}`}
        >
          <div aria-hidden className="h-[5px] w-10 rounded-full bg-line" />
          {toolbar ? (
            // Title centred on the sheet whatever sits either side of it.
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="flex justify-start">
                {leading}
                {!leading && closeButton && (
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={dismiss}
                    className="flex size-11 items-center justify-center rounded-full bg-page text-ink"
                  >
                    <X aria-hidden size={18} strokeWidth={2.25} />
                  </button>
                )}
              </div>
              <h2 className="text-center text-heading font-bold">{heading ?? title}</h2>
              <div className="flex justify-end gap-2">{actions}</div>
            </div>
          ) : hideTitle ? (
            <h2 className="sr-only">{title}</h2>
          ) : (
            <h2 className="flex min-h-11 items-center text-center text-heading font-bold">{title}</h2>
          )}
        </div>
        {!closeButton && !leading && (
          <button type="button" onClick={dismiss} className="sr-only">
            Close
          </button>
        )}
        {open && children}
      </div>
    </dialog>
  );
}
