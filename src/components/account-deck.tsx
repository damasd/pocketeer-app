"use client";

import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AccountCardFace } from "@/components/account-card";
import type { Account } from "@/lib/accounts";
import { cardTransitionName } from "@/lib/card-handoff";

type DeckAccount = Account & { balance: number };

/** Card height (AccountCardFace, not compact) and the strip of each card behind that stays visible. */
const CARD_H = 216;
const PEEK = 56;
/** Drag this far sideways (px), or flick faster than FLICK (px/ms), and the card goes to the back. */
const SEND_AT = 80;
const FLICK = 0.5;
const SLOP = 8;
const MOVE_MS = 560;
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

/**
 * Accounts of one group as a stack (Accounts page): the front card in full at the bottom, each card
 * behind it showing a strip with its name and number. Swipe the front card left or right: it follows
 * the finger, then carries on out to that side and slides round to the back while the others move
 * up one place. Tap a strip to bring that card to the front; tap the front card to edit it.
 */
export function AccountDeck({
  accounts,
  masked,
  arriving,
  label,
  onEdit,
}: {
  accounts: DeckAccount[];
  masked: boolean;
  /** Cards zooming in from the Home stack (shared view-transition names). */
  arriving: readonly string[];
  /** Spoken name for a card: name and balance. */
  label: (a: DeckAccount) => string;
  onEdit: (a: DeckAccount) => void;
}) {
  // Front first. Cards added or removed elsewhere join at the back / drop out.
  const [order, setOrder] = useState<string[]>([]);
  const ids = accounts.map((a) => a.id);
  const deck = [...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))];
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const n = deck.length;
  const els = useRef(new Map<string, HTMLDivElement>());

  // ---- Reordering, animated: remember where every card was, change the order, then each card
  // moves from its old place to its new one. The card sent back first swings out to its side.
  const pending = useRef<{ rects: Map<string, DOMRect>; sent?: { id: string; dir: 1 | -1 } } | null>(null);
  function reorder(next: string[], sent?: { id: string; dir: 1 | -1 }) {
    const rects = new Map<string, DOMRect>();
    els.current.forEach((el, id) => rects.set(id, el.getBoundingClientRect()));
    pending.current = { rects, sent };
    setOrder(next);
  }
  const deckKey = deck.join(",");
  useLayoutEffect(() => {
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    els.current.forEach((el, id) => {
      el.style.transform = "";
      const was = p.rects.get(id);
      if (!was || reduce) return;
      const now = el.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (p.sent?.id === id) {
        const side = p.sent.dir * now.width * 0.78;
        el.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) rotate(${p.sent.dir * Math.min(8, Math.abs(dx) / 20)}deg)` },
            { transform: `translate(${side}px, ${dy * 0.55}px) rotate(${p.sent.dir * 9}deg)`, offset: 0.42 },
            { transform: "none" },
          ],
          { duration: MOVE_MS, easing: EASE },
        );
      } else if (Math.abs(dy) > 0.5 || Math.abs(dx) > 0.5) {
        el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: MOVE_MS, easing: EASE });
      }
    });
  }, [deckKey]);

  // ---- Swiping the front card.
  const drag = useRef<{ id: number; x: number; y: number; t: number; dx: number; v: number; on: boolean } | null>(null);
  const swallowClick = useRef(false);
  function onDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (n < 2 || (e.pointerType === "mouse" && e.button !== 0)) return;
    if ((e.target as Element).closest("[data-no-swipe]")) return; // copy button
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, v: 0, on: false };
  }
  function onMove(e: ReactPointerEvent<HTMLDivElement>) {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.on) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      if (Math.abs(dy) > Math.abs(dx)) return void (drag.current = null); // a scroll, not a swipe
      g.on = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // pointer already gone
      }
    }
    g.v = (dx - g.dx) / Math.max(1, e.timeStamp - g.t);
    g.dx = dx;
    g.t = e.timeStamp;
    e.currentTarget.style.transform = `translateX(${dx}px) rotate(${dx / 24}deg)`;
  }
  function onUp(e: ReactPointerEvent<HTMLDivElement>) {
    const g = drag.current;
    drag.current = null;
    if (!g || g.id !== e.pointerId || !g.on) return;
    swallowClick.current = true;
    setTimeout(() => (swallowClick.current = false), 0);
    const el = e.currentTarget;
    if (Math.abs(g.dx) > SEND_AT || Math.abs(g.v) > FLICK) {
      const dir: 1 | -1 = (Math.abs(g.dx) > SEND_AT ? g.dx : g.v) > 0 ? 1 : -1;
      reorder([...deck.slice(1), deck[0]], { id: deck[0], dir });
    } else {
      const from = el.style.transform;
      el.style.transform = "";
      el.animate([{ transform: from }, { transform: "none" }], { duration: 320, easing: EASE });
    }
  }

  return (
    <div className="relative" style={{ height: CARD_H + PEEK * Math.max(0, n - 1) }}>
      {deck.map((id, i) => {
        const a = byId.get(id)!;
        const front = i === 0;
        return (
          <div
            key={id}
            ref={(el) => {
              if (el) els.current.set(id, el);
              else els.current.delete(id);
            }}
            data-slot={id}
            className={`acct-card absolute inset-x-0 rounded-card ${front ? "touch-pan-y" : ""}`}
            style={{
              top: (n - 1 - i) * PEEK,
              zIndex: n - i,
              ...(arriving.includes(id) ? { viewTransitionName: cardTransitionName(id) } : {}),
            }}
            onPointerDown={front ? onDown : undefined}
            onPointerMove={front ? onMove : undefined}
            onPointerUp={front ? onUp : undefined}
            onPointerCancel={front ? onUp : undefined}
            onClickCapture={(e) => {
              if (!swallowClick.current) return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <AccountCardFace
              name={a.name}
              accountNumber={a.accountNumber}
              colour={a.colour}
              balance={a.balance}
              masked={masked}
              copyable={front}
              row
            />
            {front ? (
              // Tapping the front card edits it (laid over the card, so the copy button stays separate).
              <button
                type="button"
                aria-label={`${label(a)}. Edit account`}
                onClick={() => onEdit(a)}
                className="absolute inset-0 rounded-card outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              />
            ) : (
              // A card behind: its visible strip brings it to the front.
              <button
                type="button"
                aria-label={`Show ${a.name}`}
                onClick={() => reorder([id, ...deck.filter((x) => x !== id)])}
                className="absolute inset-x-0 top-0 rounded-t-card outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                style={{ height: PEEK }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
