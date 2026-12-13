"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DUKKAN_MARK_PATH } from "../DukkanMark";
import { usePrefs } from "../Prefs";
import { getNotifications, markRead, notificationLink, onNotificationsChange } from "../notifications";
import { merchantMoney } from "../moneyText";
import { usePublicSettings } from "../platformPublic";

/* The dashboard's bottom-corner toasts (mock-up html:225-237, toast() html:1134-1137): a white card, a 36px rounded icon
   square in a green tint, a bold title and a muted line, popping in on a spring and fading after 3.2s. Used for
   «تم النسخ», saved, «تم تحديث الطلب», «تذكرة جديدة #n»…  The new-order pop-up (html:199-210, :1623) is the same card with
   the Dukkan «D» in an orange tile that bounces and rings, a 5s bar, × close, and the mouse holding it. */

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

/** The Dukkan «D» the new-order pop-up carries (owner, 8 Dec) */
function DkMark() {
  return (
    <svg viewBox="0 0 40 46" width={15} height={17} aria-hidden>
      <path fill="currentColor" fillRule="evenodd" d={DUKKAN_MARK_PATH} />
    </svg>
  );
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

  const timed = !!item.ms;
  return (
    <div
      role="status"
      onMouseEnter={hold}
      onMouseLeave={go}
      onClick={item.onClick}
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
    /* the list is filled from the server a moment after the page opens: what is there on that first fill is "already
       there", so the first non-empty read sets the known list */
    const first = getNotifications();
    if (first.length) check();
    return onNotificationsChange(() => {
      if (known.current === null && !getNotifications().length) return;
      check();
    });
  }, [router]);
}
