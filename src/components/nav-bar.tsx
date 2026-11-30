"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type Ref } from "react";
import {
  ChartNoAxesColumn,
  House,
  Plus,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { LogCloseButton, LogForm, LogInputButtons, LogTitle } from "@/components/log-sheet";
import { ChartFilled, HomeFilled, TargetFilled, WalletFilled } from "@/components/nav-icons";
import { Sheet } from "@/components/sheet";

/** A tab: outline icon when idle; filled icon and its name on the violet pill when selected. */
type Tab = { href: string; name: string; label: string; Icon: LucideIcon; Filled: ComponentType<{ size?: number }> };

const TABS: Tab[] = [
  { href: "/", name: "Home", label: "Home", Icon: House, Filled: HomeFilled },
  { href: "/account", name: "Account", label: "Account", Icon: Wallet, Filled: WalletFilled },
  { href: "/analytics", name: "Analytics", label: "Analytics", Icon: ChartNoAxesColumn, Filled: ChartFilled },
  { href: "/plan", name: "Target", label: "Target: plan and goals", Icon: Target, Filled: TargetFilled },
];

function isActive(pathname: string, href: string) {
  // History and Budget open from Home, so Home stays selected there (mockup).
  if (href === "/") return pathname === "/" || pathname.startsWith("/history") || pathname.startsWith("/budgets");
  return pathname.startsWith(href);
}

/** Tabs in bar order, for the slide direction between them. */
const ORDER = TABS.map((t) => t.href);

/**
 * Page transition direction: a tab to the right of the current one slides forward, to the left
 * slides back. From a page that isn't a tab (Settings, …) the page just crossfades.
 */
function directionTo(pathname: string, href: string): string[] | undefined {
  const from = ORDER.findIndex((h) => isActive(pathname, h));
  const to = ORDER.indexOf(href);
  if (from < 0 || from === to) return undefined;
  return [to > from ? "nav-forward" : "nav-back"];
}

/**
 * A tab. Selected: filled icon and the page name, over the violet pill that NavBar slides behind
 * the tabs. Idle: outline icon. The layout changes at once; NavBar animates the move.
 */
function TabLink({
  tab,
  active,
  pathname,
  onPress,
  linkRef,
}: {
  tab: Tab;
  active: boolean;
  pathname: string;
  onPress: () => void;
  linkRef: Ref<HTMLAnchorElement>;
}) {
  const { href, name, label, Icon, Filled } = tab;
  return (
    <Link
      ref={linkRef}
      href={href}
      transitionTypes={directionTo(pathname, href)}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onPress}
      className={`relative z-10 flex h-12 min-w-11 flex-none items-center justify-center rounded-full ${
        active ? "px-3.5 text-on-select" : "px-2.5 text-nav-idle hover:text-white"
      }`}
    >
      <span key={active ? "on" : "off"} className={`flex ${active ? "icon-pop" : ""}`}>
        {active ? <Filled size={20} /> : <Icon aria-hidden size={22} strokeWidth={2} />}
      </span>
      {active && (
        <span aria-hidden className="nav-label-in ml-2 text-meta font-semibold whitespace-nowrap">
          {name}
        </span>
      )}
    </Link>
  );
}

/** Same feel as the Segmented switch (segmented.tsx): the leading edge sets off first, the trailing edge follows. */
const MS = 280;
const LEAD_SPAN: [number, number] = [0, 0.8];
const TRAIL_SPAN: [number, number] = [0.18, 1];
const STEPS = 24;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const progress = (t: number, [a, b]: [number, number]) => easeInOut(Math.min(1, Math.max(0, (t - a) / (b - a))));

type Box = { x: number; w: number };

/** Fields that bring up the on-screen keyboard (not buttons, checkboxes, sliders, …). */
const NO_KEYBOARD = new Set(["button", "checkbox", "radio", "range", "color", "file", "submit", "reset", "image", "hidden"]);
function bringsKeyboard(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLInputElement) return !NO_KEYBOARD.has(el.type);
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable);
}

/** True while a text field has focus, i.e. the keyboard is up on the phone. */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const check = () => setTyping(bringsKeyboard(document.activeElement));
    // On blur, wait a moment: the keyboard's up/down arrows move focus straight to the next field.
    let t: ReturnType<typeof setTimeout> | undefined;
    const onOut = () => {
      clearTimeout(t);
      t = setTimeout(check, 50);
    };
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", onOut);
    return () => {
      clearTimeout(t);
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", onOut);
    };
  }, []);
  return typing;
}

export function NavBar() {
  const pathname = usePathname();
  const [logOpen, setLogOpen] = useState(false);
  const typing = useTyping();

  // The + button: the Log sheet grows out of it.
  const logButton = useRef<HTMLButtonElement>(null);

  // The tab you tap lights up straight away, not when its page has loaded; the address takes over
  // once it changes.
  const [pressed, setPressed] = useState<{ href: string; from: string } | null>(null);
  const showPressed = pressed !== null && pressed.from === pathname;
  const activeTab = (href: string) => (showPressed ? pressed.href === href : isActive(pathname, href));

  // One violet pill slides from the tab you left to the one you picked, stretching like the
  // Segmented switch, while every icon glides from its old place to its new one.
  const links = useRef(new Map<string, HTMLAnchorElement>());
  const pill = useRef<HTMLSpanElement>(null);
  const last = useRef<{ boxes: Map<string, Box>; active: string | null } | null>(null);
  const activeHref = TABS.find((t) => activeTab(t.href))?.href ?? null;
  useLayoutEffect(() => {
    const el = pill.current;
    if (!el) return;
    const boxes = new Map<string, Box>();
    links.current.forEach((a, href) => boxes.set(href, { x: a.offsetLeft, w: a.offsetWidth }));
    const before = last.current;
    last.current = { boxes, active: activeHref };
    const to = activeHref ? boxes.get(activeHref) : undefined;
    el.style.opacity = to ? "1" : "0";
    if (!to) return;
    el.style.left = `${to.x}px`;
    el.style.width = `${to.w}px`;
    const from = before?.active ? before.boxes.get(before.active) : undefined;
    if (!before || !from || before.active === activeHref || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Icons: start where they were, glide to where they are now.
    const glides: Animation[] = [];
    links.current.forEach((a, href) => {
      const was = before.boxes.get(href);
      const dx = was ? was.x - boxes.get(href)!.x : 0;
      if (Math.abs(dx) > 0.5)
        glides.push(a.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: MS, easing: "cubic-bezier(0.65, 0, 0.35, 1)" }));
    });
    // Pill: the edge on the side it's heading moves first, the other follows.
    const right = to.x > from.x;
    const frames = Array.from({ length: STEPS + 1 }, (_, k) => {
      const t = k / STEPS;
      const pl = progress(t, right ? TRAIL_SPAN : LEAD_SPAN);
      const pr = progress(t, right ? LEAD_SPAN : TRAIL_SPAN);
      const l = from.x + (to.x - from.x) * pl;
      const rr = from.x + from.w + (to.x + to.w - (from.x + from.w)) * pr;
      return { left: `${l}px`, width: `${rr - l}px` };
    });
    const slide = el.animate(frames, { duration: MS });
    return () => {
      slide.cancel();
      glides.forEach((g) => g.cancel());
    };
  }, [activeHref]);
  const linkRef = (href: string) => (a: HTMLAnchorElement | null) => {
    if (a) links.current.set(href, a);
    else links.current.delete(href);
  };

  if (pathname === "/login") return null;

  return (
    <>
      {/* Split bar: the four tabs in one pill, the + as its own circle beside it. */}
      <div
        className={`fixed left-1/2 z-40 flex w-[336px] -translate-x-1/2 items-center gap-2 transition-[translate,opacity] duration-200 ease-out select-none motion-reduce:transition-none ${
          // Out of the way while typing: the keyboard covers the bottom of the screen anyway.
          typing ? "pointer-events-none translate-y-[calc(100%+48px)] opacity-0" : ""
        }`}
        style={{ bottom: "max(16px, env(safe-area-inset-bottom))", viewTransitionName: "nav-bar" }}
      >
        <nav
          aria-label="Main"
          inert={typing}
          className="relative flex h-16 min-w-0 flex-1 items-center justify-between rounded-full bg-night-raised px-1.5 shadow-[0_10px_30px_rgba(17,17,17,0.28)]"
        >
          {/* The violet pill behind the selected tab (moved by the layout effect above). */}
          <span ref={pill} aria-hidden className="absolute top-2 z-0 h-12 rounded-full bg-select opacity-0 transition-opacity duration-200" />
          {TABS.map((tab) => (
            <TabLink
              key={tab.href}
              tab={tab}
              active={activeTab(tab.href)}
              pathname={pathname}
              onPress={() => setPressed({ href: tab.href, from: pathname })}
              linkRef={linkRef(tab.href)}
            />
          ))}
        </nav>
        <button
          ref={logButton}
          type="button"
          aria-label="Log transaction"
          aria-haspopup="dialog"
          inert={typing}
          onClick={() => setLogOpen(true)}
          className="flex size-16 flex-none items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_10px_30px_rgba(17,17,17,0.28)] transition-transform duration-150 ease-out active:scale-[0.92]"
        >
          <Plus aria-hidden size={26} strokeWidth={2.5} />
        </button>
      </div>
      <Sheet open={logOpen} onClose={() => setLogOpen(false)} origin={logButton} smoothHeight title="Log transaction" heading={<LogTitle />} leading={<LogCloseButton />} actions={<LogInputButtons />}>
        <LogForm onDone={() => setLogOpen(false)} />
      </Sheet>
    </>
  );
}
