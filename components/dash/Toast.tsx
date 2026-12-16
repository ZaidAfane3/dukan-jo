"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BastahLogo } from "../BastahLogo";
import { usePrefs } from "../Prefs";
import { getNotifications, markRead, notificationLink, notificationsComplete, onNotificationsChange, refreshServerNotifications } from "../notifications";
import { merchantMoney } from "../moneyText";
import { usePublicSettings } from "../platformPublic";

/* The dashboard's bottom-corner toasts (mock-up html:225-237, toast() html:1134-1137): a white card, a 36px rounded icon
   square in a green tint, a bold title and a muted line, popping in on a spring and fading after 3.2s. Used for
   «تم النسخ», saved, «تم تحديث الطلب», «تذكرة جديدة #n»…  The new-order pop-up (html:199-210, :1623) is the same card with
   Bastah's B mark in a pale Lavender tile that bounces and rings, a 5s bar, × close, and the mouse holding it. */

export type ToastInput = {
  title: React.ReactNode;
  sub?: React.ReactNode;
  /** what the rounded square shows (default ✓) */
  icon?: React.ReactNode;
  /** a pop-up with its own time and × (the new order): how long it stays, in ms */
  ms?: number;
  /** pressing the card (not ×) */
  onClick?: () => void;
  order?: boolean;
};
type Item = ToastInput & { id: number };

let items: Item[] = [];
let next = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

/** Show a toast from anywhere in the dashboard: toast({ title: "تم النسخ" }) or toast({ title: "تذكرة جديدة", sub: "#12" }) */
export function toast(t: ToastInput) {
  items = [...items, { ...t, id: next++ }];
  emit();
}
const drop = (id: number) => {
  items = items.filter((x) => x.id !== id);
  emit();
};

/** Bastah's B the new-order pop-up carries (owner, 8 Dec): the B alone (a small square tile), Purple on the light tile.
    Hidden from screen readers: the pop-up's words say what happened. */
function DkMark() {
  return <BastahLogo variant="mark" height={26} hidden />;
}

function ToastCard({ item }: { item: Item }) {
  const { lang } = usePrefs();
  const [out, setOut] = useState(false);
  const left = useRef(item.ms ?? 0);
  const since = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (item.ms) {
      /* its own time: the bar shows what is left, the mouse on it holds it */
      since.current = Date.now();
      timer.current = window.setTimeout(() => setOut(true), left.current);
      return () => window.clearTimeout(timer.current);
    }
    const a = window.setTimeout(() => setOut(true), 3200);
    return () => window.clearTimeout(a);
  }, [item.ms]);
  useEffect(() => {
    if (!out) return;
    const b = window.setTimeout(() => drop(item.id), item.ms ? 270 : 400);
    return () => window.clearTimeout(b);
  }, [out, item.id, item.ms]);

  const hold = () => {
    if (!item.ms || out) return;
    window.clearTimeout(timer.current);
    left.current -= Date.now() - since.current;
  };
  const go = () => {
    if (!item.ms || out) return;
    since.current = Date.now();
    timer.current = window.setTimeout(() => setOut(true), Math.max(0, left.current));
  };

  /* A toast that takes him somewhere (the new order) never does it while a side drawer or a pop-up is open (a campaign
     or a customer notice being written, a reply, a form): what was typed there would be lost with no question asked (their
     own close asks first). The click only closes it then; the order stays unread in the bell. */
  const press = item.onClick
    ? () => {
        if (!somethingOpen()) return item.onClick?.();
        window.clearTimeout(timer.current);
        setOut(true);
      }
    : undefined;

  const timed = !!item.ms;
  return (
    <div
      role="status"
      onMouseEnter={hold}
      onMouseLeave={go}
      onClick={press}
      style={timed ? ({ "--ms": `${item.ms}ms` } as React.CSSProperties) : undefined}
      className={`dk-toast${item.order ? " dk-toast--order" : ""}${out ? (timed ? " leaving" : " out") : ""}${item.onClick ? " cursor-pointer" : ""}`}
    >
      <span className="dk-toast-ic">{item.order ? <DkMark /> : item.icon ?? "✓"}</span>
      <div className="min-w-0">
        <b className="block">{item.title}</b>
        {item.sub && <div className="dk-toast-sub">{item.sub}</div>}
      </div>
      {timed && (
        <>
          <button
            type="button"
            className="dk-toast-x"
            aria-label={lang === "ar" ? "إغلاق" : "Close"}
            onClick={(e) => {
              e.stopPropagation();
              window.clearTimeout(timer.current);
              setOut(true);
            }}
          >
            <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M7 7L17 17M17 7L7 17" />
            </svg>
          </button>
          <i className="dk-toast-bar" aria-hidden />
        </>
      )}
    </div>
  );
}

/* a drawer or pop-up open over the page (the dashboard marks them aria-modal: Drawer.tsx, DashModal.tsx, ...); a
   drawer on its way out (no longer .on) and one hidden on the page do not count */
function somethingOpen() {
  return Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]')).some(
    (el) => !(el.classList.contains("dk-drawer") && !el.classList.contains("on")) && el.getClientRects().length > 0,
  );
}

/** Where the toasts sit (bottom corner, on the side away from the sidebar; on the other side while a drawer is open).
    Drawn once by the dashboard bar (components/DashboardBar.tsx), which every merchant page renders. It also shows the
    new-order pop-up when a customer's order arrives while the dashboard is open. */
export function Toaster() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  useNewOrderPopup();
  return (
    <div className="dk-toasts" aria-live="polite">
      {items.map((it) => (
        <ToastCard key={it.id} item={it} />
      ))}
    </div>
  );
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
        const bits = [p.name, p.city, p.total ? `${merchantMoney(Number(p.total))} ${ar ? "د.أ" : "JOD"}` : ""].filter(Boolean);
        toast({
          order: true,
          ms: 5000,
          title: ar ? `طلب جديد #${p.number ?? ""}` : `New order #${p.number ?? ""}`,
          sub: bits.join(" · "),
          onClick: () => {
            markRead(n.id);
            const href = notificationLink(n);
            if (href) router.push(href);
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
