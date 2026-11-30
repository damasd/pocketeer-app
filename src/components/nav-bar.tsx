"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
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
 * Selected: a violet pill with the filled icon and the page name. The name opens out (and the pill
 * grows) while the tab you left closes back to an outline icon, so the highlight seems to move.
 */
function TabLink({ tab, active, pathname, onPress }: { tab: Tab; active: boolean; pathname: string; onPress: () => void }) {
  const { href, name, label, Icon, Filled } = tab;
  return (
    <Link
      href={href}
      transitionTypes={directionTo(pathname, href)}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onPress}
      className={`flex h-12 min-w-11 flex-none items-center justify-center rounded-full transition-[background-color,color,padding] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
        active ? "bg-select px-3.5 text-on-select" : "px-2.5 text-nav-idle hover:text-white"
      }`}
    >
      <span key={active ? "on" : "off"} className={`flex ${active ? "icon-pop" : ""}`}>
        {active ? <Filled size={20} /> : <Icon aria-hidden size={22} strokeWidth={2} />}
      </span>
      <span
        aria-hidden
        className={`overflow-hidden text-meta font-semibold whitespace-nowrap transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
          active ? "ml-2 max-w-24 opacity-100" : "ml-0 max-w-0 opacity-0"
        }`}
      >
        {name}
      </span>
    </Link>
  );
}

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
          className="flex h-16 min-w-0 flex-1 items-center justify-between rounded-full bg-night-raised px-1.5 shadow-[0_10px_30px_rgba(17,17,17,0.28)]"
        >
          {TABS.map((tab) => (
            <TabLink
              key={tab.href}
              tab={tab}
              active={activeTab(tab.href)}
              pathname={pathname}
              onPress={() => setPressed({ href: tab.href, from: pathname })}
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
      <Sheet open={logOpen} onClose={() => setLogOpen(false)} origin={logButton} title="Log transaction" heading={<LogTitle />} leading={<LogCloseButton />} actions={<LogInputButtons />}>
        <LogForm onDone={() => setLogOpen(false)} />
      </Sheet>
    </>
  );
}
