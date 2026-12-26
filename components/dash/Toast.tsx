"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, type Transition } from "framer-motion";
import { onAccountChange } from "../accountChange";
import { BastahLogo } from "../BastahLogo";
import { leaveFirst } from "../leaveGuard";
import { tabState } from "../oneTab";
import { usePrefs } from "../Prefs";
import { getNotifications, markRead, notificationLink, notificationsComplete, onNotificationsChange, refreshServerNotifications } from "../notifications";
import { jodText, MERCHANT_MONEY } from "../moneyText";
import { inLang, KNOWN_CITIES } from "../safeOrder";
import { usePublicSettings } from "../platformPublic";
import { choosePlace, mouseMoved, tookPlace, type Box, type Place } from "./toastPlace";
import "./toastStack.css";

/* The one toast stack of the dashboard and Diwan: every pop-up note goes through it (the corner toasts «تم النسخ»,
   «تم تحديث الطلب», «تذكرة جديدة #n», the new-order pop-up, the Undo note (UndoToast.tsx), the "not saved" notes
   (SaveNotice.tsx), the "Sending…" bar (heldSend.tsx), the notes Orders, Reports, Wallet, Discounts, Settings and Diwan
   show). Rebuilt in our own code from Bencho's "Toast stack" block (https://bencho.dev/blocks/toast-stack, MIT,
   licenses/bencho-toast-stack-LICENSE.txt; the reference is kept in Downloads\Dukkan-QA\animations\toast-stack):
   - at most 3 show: the newest in front at the bottom, the two before it tucked behind, each 14px higher and 5% smaller,
     drawn plain (their words faded out), so only a strip of each peeks out above the front one;
   - the mouse on the stack (or the keyboard focus in it) fans them out into a list 10px apart; their time stops meanwhile;
     a toast that shows under a resting mouse is not held by it, and leaves by itself, also one that takes the place of
     the toast he just pressed;
   - every move is a spring (stiffness 380, damping 34, mass 1); a new one rises in from 24px below, one that goes slides
     60px towards its screen edge and fades (.22s);
   - bottom corner on the end side (the right in English, the left in Arabic, moving mirrored); it moves to the other
     corner, or up, when it would cover the page's main button or a dialog's (as the Undo note always did);
   - reduced motion: nothing moves, the toasts only appear and disappear. */

type ToastTone = "good" | "bad" | "warn" | "info" | "none";

export type ToastInput = {
  /** a toast with the same key takes the place of the one showing (that one leaves) */
  key?: string;
  title: React.ReactNode;
  sub?: React.ReactNode;
  /** the icon's colour and shape: good ✓ (default), bad !, warn !, info i, none (no icon) */
  tone?: ToastTone;
  /** an icon of its own instead of the tone's */
  icon?: React.ReactNode;
  /** a pop-up with its own time, × and time bar (the new order): how long it stays, in ms */
  ms?: number;
  /** how long it shows (ms, counted while it is really seen); null: until closed or taken away. Default 3200 */
  duration?: number | null;
  /** a × to close it */
  closable?: boolean;
  closeLabel?: string;
  /** a thin bar along its bottom edge that runs out with its time */
  bar?: boolean;
  /** buttons after the words (Undo, Try again…); a function gets the seconds left */
  action?: React.ReactNode | ((t: { left: number }) => React.ReactNode);
  /** pressing the card (not its buttons) */
  onClick?: () => void;
  /** its time ran out */
  onTimeout?: () => void;
  /** its × was pressed */
  onClose?: () => void;
  role?: "status" | "alert";
  /** the new-order pop-up: Bastah's B in a pale Lavender square that bounces and rings */
  order?: boolean;
};
type Item = { id: number; key?: string; t: ToastInput };

/* ---------------- the list (shared by every page; kept while the app moves between pages) ---------------- */

let items: Item[] = [];
let seq = 1;
/** how long each toast has really been seen, in ms (kept outside the cards, so a card drawn again goes on where it was) */
const used = new Map<number, number>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
const EMPTY: Item[] = [];
/* another account: a new-order pop-up still showing is the one before's customer */
onAccountChange(() => {
  items = items.filter((x) => !x.t.order);
  emit();
});

/** Show a toast from anywhere: toast({ title: "تم النسخ" }) or toast({ title: "تذكرة جديدة", sub: "#12" }). Answers its id. */
export function toast(t: ToastInput): number {
  const id = seq++;
  const rest = t.key ? items.filter((x) => x.key !== t.key) : items;
  items = [...rest, { id, key: t.key, t }];
  emit();
  return id;
}

/** Changes the words or buttons of the toast with this key where it is (no new entrance); false when none shows.
    `restart`: its time starts again from nothing. */
export function updateToast(key: string, t: ToastInput, o: { restart?: boolean } = {}): boolean {
  const it = items.find((x) => x.key === key);
  if (!it) return false;
  if (o.restart) used.delete(it.id);
  items = items.map((x) => (x.key === key ? { ...x, t } : x));
  emit();
  return true;
}

/** Takes a toast away (by its id or its key) */
export function dismissToast(which: number | string): void {
  const next = items.filter((x) => (typeof which === "number" ? x.id !== which : x.key !== which));
  if (next.length === items.length) return;
  items = next;
  emit();
}

/* ---------------- where the stack is drawn: once, whoever asks for it first ---------------- */

/* The dashboard bar, SaveNotice (every merchant page, the store designer too) and every <StackToast> can draw the stack;
   only the first one still on the page does, so there is always exactly one. */
let hosts: number[] = [];
let hostSeq = 0;
const hostListeners = new Set<() => void>();
const subscribeHosts = (f: () => void) => {
  hostListeners.add(f);
  return () => {
    hostListeners.delete(f);
  };
};

export function ToastHost() {
  const [me] = useState(() => ++hostSeq);
  useEffect(() => {
    hosts = [...hosts, me];
    hostListeners.forEach((f) => f());
    return () => {
      hosts = hosts.filter((h) => h !== me);
      hostListeners.forEach((f) => f());
    };
  }, [me]);
  const owner = useSyncExternalStore(subscribeHosts, () => hosts[0] ?? 0, () => 0);
  return owner === me ? <Stack /> : null;
}

/** A toast that shows while this is on the page (and `show` is not false): for a note a page keeps in its own state. It
    goes when this goes. A new `version` (by default its words, when they are text) brings it in as a new toast in
    front; the one before stays tucked behind it for a moment (LINGER_MS) and goes by itself. */
export function StackToast({ show = true, version, ...t }: ToastInput & { show?: boolean; version?: string | number }) {
  const base = useId();
  const v = version ?? `${typeof t.title === "string" ? t.title : ""}|${typeof t.sub === "string" ? t.sub : ""}`;
  const key = `${t.key ?? base}:${v}`;
  const latest = useRef(t);
  latest.current = t;
  /* still on the page and showing: a key that changes then is a newer note, not the note going away */
  const here = useRef({ on: true, show, key: "" });
  here.current.show = show;
  useEffect(() => {
    here.current.on = true;
    return () => {
      here.current.on = false;
    };
  }, []);
  useEffect(() => {
    if (!show) return;
    const mine = latest.current;
    here.current.key = key;
    toast({ duration: null, ...mine, key });
    return () => {
      /* known only once this render's effects have run: whether this went (or was hidden), or only its words changed */
      queueMicrotask(() => {
        /* shown again under the same key (React's development double run): nothing to do */
        if (here.current.on && here.current.show && here.current.key === key) return;
        if (here.current.on && here.current.show) updateToast(key, { ...mine, key, duration: LINGER_MS, action: undefined, onClose: undefined }, { restart: true });
        else dismissToast(key);
      });
    };
  }, [show, key]);
  /* its words and buttons as the page has them now */
  useEffect(() => {
    if (show) updateToast(key, { duration: null, ...t, key });
  });
  return <ToastHost />;
}

/* ---------------- the stack ---------------- */

/** how long a page's note stays tucked behind a newer one */
const LINGER_MS = 3200;

const MAX = 3;
const PEEK = 14;
const GAP = 10;
const SPRING: Transition = { type: "spring", stiffness: 380, damping: 34, mass: 1 };
const LEAVE: Transition = { duration: 0.22, ease: [0.4, 0, 1, 1] };
const NONE: Transition = { duration: 0 };
const FADE: Transition = { duration: 0.15 };

function Stack() {
  const list = useSyncExternalStore(subscribe, () => items, () => EMPTY);
  const { lang } = usePrefs();
  const rtl = lang === "ar";
  const reduce = !!useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const area = useRef<HTMLDivElement>(null);
  const { hover, bind } = useHover(list, area);
  const [focus, setFocus] = useState(false);
  const held = (hover || focus) && list.length > 0;
  const heldRef = useRef(held);
  heldRef.current = held;
  const [heights, setHeights] = useState<Record<number, number>>({});
  const front = list[list.length - 1];
  const place = usePlace(list.length > 0, held, area, front ? `${front.id}:${heights[front.id] ?? 0}` : "");

  /* (a card with the focus can go away: nothing is held once the stack is empty) */
  useEffect(() => {
    if (!list.length) setFocus(false);
  }, [list.length]);

  const shown = [...list].reverse(); /* newest first */
  const hOf = (id: number) => heights[id] ?? 64;
  const frontH = shown.length ? hOf(shown[0].id) : 0;
  const count = Math.min(shown.length, MAX);
  let acc = 0;
  const pos = shown.map((it, i) => {
    const h = hOf(it.id);
    if (held) {
      const y = -acc;
      if (i < MAX) acc += h + GAP;
      return { y: i < MAX ? y : -acc, scale: 1, height: "auto" as const, opacity: i < MAX ? 1 : 0 };
    }
    const k = Math.min(i, MAX - 1);
    return { y: -k * PEEK, scale: 1 - k * 0.05, height: i === 0 ? ("auto" as const) : frontH, opacity: i < MAX ? 1 : 0 };
  });
  const areaH = !count ? 0 : held ? acc - GAP : frontH + (count - 1) * PEEK;
  /* towards its own screen edge: the right one on the end side in English, the left one in Arabic */
  const out = (place.side === "end") !== rtl ? 60 : -60;

  if (!mounted) return null;
  return createPortal(
    /* above the page, its bar and side menu, and above every pop-up, dialog and drawer (Bastah's pop-ups are z-[100],
       a theme's preview z-[110]): what he just did can be undone even when one opens meanwhile (the stack moves off
       their buttons, see usePlace). Only the other-tab screen (z-[200]), which stops this tab, covers it. */
    <section
      className="dash tst-stack"
      data-side={place.side}
      data-rtl={rtl || undefined}
      aria-label={rtl ? "الإشعارات" : "Notifications"}
      aria-live="polite"
      aria-relevant="additions text"
      style={place.lift ? ({ "--tst-lift": `${place.lift}px` } as React.CSSProperties) : undefined}
    >
      <div
        ref={area}
        className="tst-area"
        data-open={held || undefined}
        style={{ height: areaH }}
        {...bind}
        onFocus={(e) => e.target.matches(":focus-visible") && setFocus(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocus(false)}
      >
        <AnimatePresence initial={false}>
          {shown.map((it, i) => (
            <Card
              key={it.id}
              item={it}
              index={i}
              held={held}
              heldRef={heldRef}
              pos={pos[i]}
              out={out}
              reduce={reduce}
              lang={lang}
              onHeight={(h) => setHeights((m) => (m[it.id] === h ? m : { ...m, [it.id]: h }))}
            />
          ))}
        </AnimatePresence>
      </div>
    </section>,
    document.body,
  );
}

function Card({
  item,
  index,
  held,
  heldRef,
  pos,
  out,
  reduce,
  lang,
  onHeight,
}: {
  item: Item;
  index: number;
  held: boolean;
  heldRef: React.RefObject<boolean>;
  pos: { y: number; scale: number; height: number | "auto"; opacity: number };
  out: number;
  reduce: boolean;
  lang: "ar" | "en";
  onHeight: (h: number) => void;
}) {
  const t = item.t;
  const duration = t.ms ?? (t.duration === undefined ? 3200 : t.duration);
  const closable = t.closable ?? !!t.ms;
  const bar = t.bar ?? !!t.ms;
  const card = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(duration ? Math.ceil(duration / 1000) : 0);
  const latest = useRef(t);
  latest.current = t;
  const heightCb = useRef(onHeight);
  heightCb.current = onHeight;

  /* it goes with the focus on one of its buttons: that goes back to the page, or it would hold the toasts that stay */
  const here = useIsPresent();
  useEffect(() => {
    const on = document.activeElement;
    if (!here && on instanceof HTMLElement && card.current?.contains(on)) on.blur();
  }, [here]);

  /* its natural height, for the fanned-out list and for the ones tucked behind the front one */
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const measure = () => heightCb.current(Math.round(el.offsetHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* its time runs while it is really seen: stopped while the stack is held (mouse or focus on it), the tab is hidden
     or "open in another tab" covers it (he comes back from the designer to the Undo of the theme he put on).
     --tp (0 to 1) is the part used, for the time bar and the Undo ring */
  useEffect(() => {
    if (!duration) return;
    let last = performance.now();
    let frame = 0;
    let shownLeft = -1;
    const tick = (now: number) => {
      /* no frames come while the tab is hidden: the first one back never counts more than a moment */
      const dt = Math.min(250, Math.max(0, now - last));
      last = now;
      let u = used.get(item.id) ?? 0;
      if (!heldRef.current && !document.hidden && tabState() !== "inactive") u += dt;
      used.set(item.id, u);
      const part = Math.min(1, u / duration);
      card.current?.style.setProperty("--tp", String(part));
      const s = Math.max(0, Math.ceil((duration - u) / 1000));
      if (s !== shownLeft) {
        shownLeft = s;
        setLeft(s);
      }
      if (part >= 1) {
        used.delete(item.id);
        latest.current.onTimeout?.();
        dismissToast(item.id);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [duration, item.id, heldRef]);

  const close = () => {
    used.delete(item.id);
    latest.current.onClose?.();
    dismissToast(item.id);
  };

  /* A toast that takes him somewhere (the new order) never does it while a side drawer or a pop-up is open (a campaign
     or a customer notice being written, a reply, a form): what was typed there would be lost with no question asked (their
     own close asks first). The click only closes it then; the order stays unread in the bell. */
  const press = t.onClick
    ? (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest("button, a")) return;
        if (!somethingOpen()) return latest.current.onClick?.();
        close();
      }
    : undefined;

  const behind = !held && index > 0;
  const tone = t.order ? "order" : t.tone ?? "good";
  const icon = t.order ? <BastahLogo variant="mark" height={22} hidden /> : t.icon ?? TONE_ICON[tone as ToastTone];
  const action = typeof t.action === "function" ? t.action({ left }) : t.action;
  const closeLabel = t.closeLabel ?? (lang === "ar" ? "إغلاق" : "Close");

  return (
    <motion.div
      ref={card}
      role={t.role ?? "status"}
      className={`tst-card${t.onClick ? " cursor-pointer" : ""}`}
      data-behind={behind || undefined}
      data-tone={tone}
      /* folded, the ones behind are only a strip: out of the Tab order and hidden from screen readers (as in the
         reference); the mouse or the focus on the stack fans them out and they are back */
      inert={behind || index >= MAX}
      style={{ zIndex: 50 - index }}
      initial={reduce ? { opacity: 0, y: 0, scale: 1, x: 0 } : { opacity: 0, y: 24, scale: 1, x: 0 }}
      animate={{ y: pos.y, scale: pos.scale, height: pos.height, opacity: pos.opacity, x: 0 }}
      exit={reduce ? { opacity: 0, transition: FADE } : { x: out, opacity: 0, transition: LEAVE }}
      transition={reduce ? { default: NONE, opacity: FADE } : SPRING}
      onClick={press}
    >
      <div ref={body} className="tst-body">
        {icon && (
          <span className={`tst-ic${t.order ? " tst-ic--order" : ""}`} aria-hidden>
            {icon}
          </span>
        )}
        <div className="tst-text">
          <b className="tst-title">{t.title}</b>
          {t.sub && <div className="tst-sub">{t.sub}</div>}
        </div>
        {action}
        {closable && (
          <button
            type="button"
            className="tst-x"
            aria-label={closeLabel}
            title={closeLabel}
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
          >
            <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
              <path d="M7 7L17 17M17 7L7 17" />
            </svg>
          </button>
        )}
      </div>
      {bar && !!duration && <i className="tst-bar" aria-hidden />}
    </motion.div>
  );
}

/* the tone icons: two-tone, no tile (a tinted shape and a line over it) */
const TONE_ICON: Record<ToastTone, React.ReactNode> = {
  good: (
    <svg viewBox="0 0 24 24" width={22} height={22} fill="none" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" className="tst-tint" />
      <path d="m7.5 12.3 3 3 6-6.3" className="tst-line" />
    </svg>
  ),
  bad: (
    <svg viewBox="0 0 24 24" width={22} height={22} fill="none" strokeWidth={2.2} strokeLinecap="round">
      <circle cx="12" cy="12" r="10" className="tst-tint" />
      <path d="M12 7.5v5.5M12 16.5h.01" className="tst-line" />
    </svg>
  ),
  warn: (
    <svg viewBox="0 0 24 24" width={22} height={22} fill="none" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.3 3.9a2 2 0 0 1 3.4 0l8 13.6A2 2 0 0 1 20 20.5H4a2 2 0 0 1-1.7-3z" className="tst-tint" />
      <path d="M12 9v4.5M12 17h.01" className="tst-line" />
    </svg>
  ),
  info: (
    <svg viewBox="0 0 24 24" width={22} height={22} fill="none" strokeWidth={2.2} strokeLinecap="round">
      <circle cx="12" cy="12" r="10" className="tst-tint" />
      <path d="M12 11v5.5M12 7.5h.01" className="tst-line" />
    </svg>
  ),
  none: null,
};

/* a drawer or pop-up open over the page (the dashboard marks them aria-modal: Drawer.tsx, DashModal.tsx, ...); a
   drawer on its way out (no longer .on) and one hidden on the page do not count */
function somethingOpen() {
  return Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]')).some(
    (el) => !(el.classList.contains("dk-drawer") && !el.classList.contains("on")) && el.getClientRects().length > 0,
  );
}

/* the buttons the stack never covers: the page's main button (the one he just pressed, a form's submit or a Save:
   StatefulButton.tsx), every button
   of a pop-up, dialog or drawer open over the page (it is drawn above them), and those of another note at the bottom
   (data-undo-avoid: the tour bar), and the orders' selection bar whole, with its count */
const KEEP_CLEAR =
  'main button[type="submit"], main [data-save-state], [data-bastah-popup] button, [role="dialog"] button, [role="alertdialog"] button, [aria-modal="true"] button, [data-undo-avoid] button, .ob-selbar.on';
function buttonsToKeep(): Box[] {
  const list = Array.from(document.querySelectorAll<HTMLElement>(KEEP_CLEAR));
  const a = document.activeElement;
  if (a instanceof HTMLElement && a.tagName === "BUTTON" && a.closest("main")) list.push(a);
  return list.flatMap((b) => {
    if (b.closest(".tst-stack")) return [];
    const q = b.getBoundingClientRect();
    return q.width > 0 ? [q] : [];
  });
}

/* Never over the page's main button: the stack sits in the bottom corner on the end side (the start side while a
   dashboard drawer is open there), where a form's Save button often is (right after he pressed it). When it would cover
   one of the buttons above, it moves to the other corner, and when that is taken too (always so on a phone) it sits just
   above them (toastPlace.ts). Its place is chosen before each toast is seen (`stamp`: the toast in front and its height),
   also when it comes in under the mouse, and again while the page scrolls or resizes under it, when something opens,
   closes or finishes sliding, and when he takes the mouse off it; not while the mouse or the focus is on it (it would
   jump away from under the mouse). */
function usePlace(on: boolean, held: boolean, area: React.RefObject<HTMLDivElement | null>, stamp: string): Place {
  const [place, setPlace] = useState<Place>({ side: "end", lift: 0 });
  const now = useRef(place);
  const heldRef = useRef(held);
  heldRef.current = held;
  const choose = useCallback(() => {
    const el = area.current;
    const stack = el?.closest<HTMLElement>(".tst-stack");
    if (!el || !stack || !el.offsetHeight) return;
    /* measured in each corner itself, with no lift (the start one is past the side menu on a wide screen) */
    const side = stack.dataset.side;
    const lift = stack.style.getPropertyValue("--tst-lift");
    stack.style.setProperty("--tst-lift", "0px");
    const boxAt = (s: Place["side"]) => {
      stack.dataset.side = s;
      return el.getBoundingClientRect();
    };
    const boxes = { start: boxAt("start"), end: boxAt("end") };
    stack.dataset.side = side;
    if (lift) stack.style.setProperty("--tst-lift", lift);
    else stack.style.removeProperty("--tst-lift");
    /* the corner it sits in by itself: the end one, or the start one while a dashboard drawer is open */
    const next = choosePlace(document.querySelector(".dk-drawer.on") ? "start" : "end", boxes, buttonsToKeep());
    if (next.side === now.current.side && next.lift === now.current.lift) return;
    now.current = next;
    setPlace(next);
  }, [area]);
  useLayoutEffect(() => {
    if (on) choose();
  }, [on, stamp, choose]);
  useEffect(() => {
    if (!on || held) return;
    let frame = 0;
    /* at most one check a frame */
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => !heldRef.current && choose());
    };
    check();
    window.addEventListener("scroll", check, { passive: true, capture: true });
    window.addEventListener("resize", check);
    document.addEventListener("transitionend", check, true);
    document.addEventListener("animationend", check, true);
    const watch = new MutationObserver(check);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", check, { capture: true });
      window.removeEventListener("resize", check);
      document.removeEventListener("transitionend", check, true);
      document.removeEventListener("animationend", check, true);
    };
  }, [on, held, choose]);
  /* when the last toast has gone, the next one starts from its own corner again */
  useEffect(() => {
    if (on) return;
    now.current = { side: "end", lift: 0 };
    setPlace(now.current);
  }, [on]);
  return place;
}

/* The mouse holds the stack (its time stops, the toasts fan out) only once it really moved onto it: a toast that shows
   under a resting mouse leaves by itself. A finger on it holds it for a moment, as nothing says when it "left". */
const TOUCH_HOLD_MS = 4000;
function useHover(list: Item[], area: React.RefObject<HTMLDivElement | null>) {
  const [hover, setHover] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef(0);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const at = { x: e.clientX, y: e.clientY };
      const moved = mouseMoved(last.current, at);
      last.current = at;
      if (moved && area.current?.contains(e.target as Node)) setHover(true);
    };
    document.addEventListener("pointermove", move, { passive: true, capture: true });
    return () => {
      document.removeEventListener("pointermove", move, { capture: true });
      window.clearTimeout(timer.current);
    };
  }, [area]);
  /* the mouse can leave while a card under it goes away: nothing is held once the stack is empty, nor is a new toast in
     the place of the one he pressed */
  const before = useRef<number[]>([]);
  useEffect(() => {
    const now = list.map((x) => x.id);
    if (!now.length || tookPlace(before.current, now)) setHover(false);
    before.current = now;
  }, [list]);
  return {
    hover,
    bind: {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.pointerType !== "touch") return;
        setHover(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setHover(false), TOUCH_HOLD_MS);
      },
      onPointerLeave: (e: React.PointerEvent) => e.pointerType !== "touch" && setHover(false),
    },
  };
}

/** The stack (bottom corner, on the side away from the sidebar) and the new-order pop-up. Drawn once by the dashboard
    bar (components/DashboardBar.tsx), which every merchant page renders: it shows the new-order pop-up when a customer's
    order arrives while the dashboard is open. */
export function Toaster() {
  useNewOrderPopup();
  return <ToastHost />;
}

/* the new-order pop-up: a customer's order that reaches the bell while a dashboard page is open (orderPlaced, from the
   server: notifications.ts). Orders already there when the page opened don't pop up; each one pops up once per tab. */
const POPPED = new Set<string>();
const OLD_GRACE_MS = 10 * 60_000;
function useNewOrderPopup() {
  const { lang } = usePrefs();
  const router = useRouter();
  const known = useRef<Set<string> | null>(null);
  const langRef = useRef(lang);
  langRef.current = lang;
  /* Diwan's switch (platform setting new_order_popup, saved and served by the server): off, a new order only reaches the
     bell and the Orders page. Read through a ref so flipping it never re-runs the watcher below. */
  const onRef = useRef(true);
  onRef.current = usePublicSettings().new_order_popup.on;
  useEffect(() => {
    const openedAt = Date.now();
    const check = () => {
      const list = getNotifications().filter((n) => n.kind === "orderPlaced");
      if (known.current === null) {
        known.current = new Set(list.map((n) => n.id));
        return;
      }
      for (const n of list) {
        if (known.current.has(n.id)) continue;
        known.current.add(n.id);
        /* still counted as seen while off, so switching it back on never pops up a pile of old orders */
        if (n.read || POPPED.has(n.id) || !onRef.current) continue;
        /* an order from before the page opened is not new (the first answer failed offline and the bell filled later);
           a few minutes' grace for a clock here behind the server's */
        if (n.ts < openedAt - OLD_GRACE_MS) continue;
        POPPED.add(n.id);
        const ar = langRef.current === "ar";
        const p = n.params;
        const bits = [p.name, p.city && inLang(String(p.city), KNOWN_CITIES, ar ? "ar" : "en"), p.total ? jodText(Number(p.total), ar ? "ar" : "en", MERCHANT_MONEY) : ""].filter(Boolean);
        toast({
          order: true,
          ms: 5000,
          title: ar ? `طلب جديد #${p.number ?? ""}` : `New order #${p.number ?? ""}`,
          sub: bits.join(" · "),
          onClick: () => {
            markRead(n.id);
            const href = notificationLink(n);
            if (href) leaveFirst(() => router.push(href));
          },
        });
      }
    };
    /* The list is filled from the server a moment after the page opens: what is there on that first answer is "already
       there" and sets the known list, even when it is empty (a bell with nothing in it still pops up the first new order).
       A list the server already answered (another dashboard page fetched it) sets it at once. Before that the list holds
       only this tab's own notices (kept over a reload), never his orders: taking the known list from them would pop up
       every unread order of the last minutes again after a reload, so until the first answer, changes wait. */
    let answered = false;
    let alive = true;
    if (notificationsComplete()) check();
    /* the same request the dashboard bar sends (one at a time: notifications.ts) */
    void refreshServerNotifications().then(() => {
      answered = true;
      if (alive && known.current === null) check();
    });
    const stop = onNotificationsChange(() => {
      if (known.current === null && !answered && !notificationsComplete()) return;
      check();
    });
    return () => {
      alive = false;
      stop();
    };
  }, [router]);
}
