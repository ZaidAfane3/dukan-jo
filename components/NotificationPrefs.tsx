"use client";

import { useEffect, useRef, useState } from "react";
import { brandName } from "./content";
import { DashboardBar } from "./DashboardBar";
import { merchantCall, onServer } from "./merchantApi";
import { NOTIFY_CHANNELS, NOTIFY_EVENTS, OLD_LOCAL_KEY, fromOldLocal, fullNotifyPrefs, defaultNotifyPrefs, notifyLive, type NotifyChannel, type NotifyEvent, type NotifyPrefs } from "./notifyPrefs";
import { usePrefs } from "./Prefs";
import { bounceIfSuspended } from "./suspended";
import { dropUndos, offerUndo } from "./undo";
import { usePageTitle } from "./pageTitle";
import { SET_ICONS, SettingsTop, TwoTone } from "./Settings";

/* each event's two-tone icon at the start of its row (mock-up themes-account.js:733-734): new orders, the store, a star,
   the truck, a question, the alert badge, the empty box */
const rowIcons: Record<NotifyEvent, keyof typeof SET_ICONS> = {
  newOrder: "orders",
  storeRating: "store",
  productRating: "star",
  shippingRating: "truck",
  customerQuestion: "help",
  lowStock: "alert",
  outOfStock: "empty",
};

/* the column heads' icons: WhatsApp's bubble and the envelope, one colour (owner, 9 Dec: they keep their old icons) */
const channelIcons: Record<NotifyChannel, React.ReactNode> = {
  whatsapp: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d="M3 21l1.6-4.7A8.5 8.5 0 1 1 8 19.6Z" />
      <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-2-1-1 .8c-1-.4-1.8-1.2-2.2-2.2l.8-1-1-2Z" />
    </svg>
  ),
  email: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
    </svg>
  ),
};
/* the switch columns: 120px and 140px, 62px each on a phone (mock-up themes-account.js:603, 613) */
const colW: Record<NotifyChannel, string> = { whatsapp: "w-[62px] sm:w-[120px]", email: "w-[62px] sm:w-[140px]" };

/* Which events should reach him by email (and, later, by WhatsApp: each one has its own switch).
   A signed-in merchant's choices are kept on Dukkan's server (/api/notification-prefs, table notification_prefs), and
   server/notify.ts reads the email switch of an event before it emails him about it. Only the switches that do something
   today can be flipped (notifyPrefs.ts notifyLive: new orders and the two stock alerts, by email). WhatsApp is not built,
   and customers can't send ratings or questions to Dukkan yet, so those switches are shown off, can't be flipped and
   say "Coming soon"; what was saved for them before stays saved as it was. Each switch is saved as it is flipped (shown
   at once, put back if the server refuses it). Choices this browser kept before that are handed to the server once, if
   it has none yet, then forgotten here. In the tour (or signed out) nothing is sent: the choices stay in this browser's
   storage, as before (the tour's storage is its own copy, demoSandbox.ts). The bell shows every event whatever he
   chose here: it is his record of what happened. */

const rows: Record<"en" | "ar", Record<NotifyEvent, string>> = {
  en: {
    newOrder: "New orders",
    storeRating: "Store rating",
    productRating: "Product rating",
    shippingRating: "Shipping company rating",
    customerQuestion: "A question from a customer",
    lowStock: "A product is almost out of stock",
    outOfStock: "Products have run out",
  },
  ar: {
    newOrder: "طلبات جديدة",
    storeRating: "تقييم المتجر",
    productRating: "تقييم المنتجات",
    shippingRating: "تقييم شركة الشحن",
    customerQuestion: "إرسال سؤال من عميل",
    lowStock: "تنبيه قرب انتهاء كمية منتج",
    outOfStock: "نبهني عند نفاد كمية المنتجات",
  },
};

const copy = {
  en: {
    title: "Customize notifications",
    tab: "Customize notifications",
    type: "Notification type",
    whatsapp: "WhatsApp",
    email: "Email",
    saved: "Saved",
    failed: "Couldn't save. Check your connection and try again.",
    loading: "Loading your choices…",
    loadFailed: "Couldn't load your choices. Check your connection and try again.",
    retry: "Try again",
    hint: "Choose which events reach you, by WhatsApp, by email, or both.",
    soon: "Coming soon",
    /* the undo note at the bottom (UndoToast.tsx) */
    undoOn: (ch: string, row: string) => `${ch} turned on for “${row}”`,
    undoOff: (ch: string, row: string) => `${ch} turned off for “${row}”`,
  },
  ar: {
    title: "تخصيص الإشعارات",
    tab: "تخصيص الإشعارات",
    type: "نوع الإشعار",
    whatsapp: "واتساب",
    email: "البريد الإلكتروني",
    saved: "تم الحفظ",
    failed: "تعذّر الحفظ. تحقق من اتصالك وحاول مجددًا.",
    loading: "جارٍ تحميل اختياراتك…",
    loadFailed: "تعذّر تحميل اختياراتك. تحقق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
    hint: "اختر الأحداث التي تصلك، عبر واتساب أو البريد الإلكتروني أو الاثنين.",
    soon: "قريبًا",
    undoOn: (ch: string, row: string) => `فُعّل ${ch} لـ«${row}»`,
    undoOff: (ch: string, row: string) => `أُوقف ${ch} لـ«${row}»`,
  },
};

const API = "/api/notification-prefs";

/* ---------------- this browser (the tour, or signed out) ---------------- */

function readLocal(): string | null {
  try {
    return localStorage.getItem(OLD_LOCAL_KEY);
  } catch {
    return null;
  }
}

/* kept in the shape the page always used: { whatsapp: [...], email: [...] } in the events' order */
function writeLocal(p: NotifyPrefs) {
  try {
    localStorage.setItem(OLD_LOCAL_KEY, JSON.stringify({ whatsapp: NOTIFY_EVENTS.map((e) => p[e].whatsapp), email: NOTIFY_EVENTS.map((e) => p[e].email) }));
  } catch {
    /* storage unavailable */
  }
}

function forgetLocal() {
  try {
    localStorage.removeItem(OLD_LOCAL_KEY);
  } catch {
    /* storage unavailable */
  }
}

/* ---------------- the page ---------------- */

type Phase = "loading" | "ready" | "failed";
type Status = null | "saved" | "savedLocal" | "failed";

export function NotificationPrefs() {
  const { lang } = usePrefs();
  const c = copy[lang];
  const labels = rows[lang];

  const [phase, setPhase] = useState<Phase>("loading");
  const [prefs, setPrefsState] = useState<NotifyPrefs>(defaultNotifyPrefs);
  const [status, setStatus] = useState<Status>(null);
  const [attempt, setAttempt] = useState(0);
  const server = useRef(false);
  /* the switches as shown, for the saves queued behind each other */
  const current = useRef<NotifyPrefs>(prefs);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setPrefs = (next: NotifyPrefs | ((p: NotifyPrefs) => NotifyPrefs)) => {
    const value = typeof next === "function" ? next(current.current) : next;
    current.current = value;
    setPrefsState(value);
  };

  const show = (s: Status) => {
    if (statusTimer.current) clearTimeout(statusTimer.current);
    setStatus(s);
    /* "Saved" goes away after a moment; a failure stays until the next save */
    if (s === "saved" || s === "savedLocal") statusTimer.current = setTimeout(() => setStatus(null), 1500);
  };

  usePageTitle(`${brandName(lang)} | ${c.title}`);

  useEffect(() => () => {
    if (statusTimer.current) clearTimeout(statusTimer.current);
    /* only this page can flip its switches back */
    dropUndos("notify-prefs");
  }, []);

  useEffect(() => {
    let alive = true;
    server.current = onServer();
    if (!server.current) {
      setPrefs(fromOldLocal(readLocal()) ?? defaultNotifyPrefs());
      setPhase("ready");
      return;
    }
    setPhase("loading");
    void (async () => {
      const r = await merchantCall(API, "GET");
      if (!alive) return;
      if (r?.status === 401) void bounceIfSuspended();
      if (r?.status !== 200 || r.data.result !== "ok") return void setPhase("failed");
      let loaded = fullNotifyPrefs(r.data.prefs);
      /* what this browser kept before the choices lived on the server: handed over once, only while the server has none */
      const raw = readLocal();
      if (raw !== null) {
        const old = fromOldLocal(raw);
        if (old && r.data.saved !== true) {
          const m = await merchantCall(API, "PUT", { prefs: old, first: true });
          if (!alive) return;
          /* not handed over: kept here for the next visit, and the page waits for the server rather than show a guess */
          if (m?.status !== 200 || m.data.result !== "ok") return void setPhase("failed");
          loaded = fullNotifyPrefs(m.data.prefs);
        }
        forgetLocal();
      }
      setPrefs(loaded);
      setPhase("ready");
    })();
    return () => {
      alive = false;
    };
  }, [attempt]);

  const toggle = (event: NotifyEvent, ch: NotifyChannel, undoing = false) => {
    /* a "Coming soon" switch is never flipped: its saved value waits as it is */
    if (phase !== "ready" || !notifyLive(event, ch)) return;
    const was = current.current[event][ch];
    setPrefs((p) => ({ ...p, [event]: { ...p[event], [ch]: !was } }));
    /* an Undo flips it back the same way (saved like any flip), unless it was flipped again since */
    if (!undoing)
      offerUndo({
        scope: "notify-prefs",
        label: (l) => (was ? copy[l].undoOff : copy[l].undoOn)(copy[l][ch], rows[l][event]),
        undo: () => {
          if (current.current[event][ch] !== !was) return false;
          toggle(event, ch, true);
        },
      });

    if (!server.current) {
      writeLocal(current.current);
      show("savedLocal");
      return;
    }

    /* one save at a time, in order; each sends this event's switches as they are when it goes */
    pending.current++;
    queue.current = queue.current.then(async () => {
      const r = await merchantCall(API, "PUT", { prefs: { [event]: current.current[event] } });
      pending.current--;
      if (r?.status === 200 && r.data.result === "ok") {
        /* the server's copy is shown once nothing else is on its way (another device may have changed other rows) */
        if (!pending.current) setPrefs(fullNotifyPrefs(r.data.prefs));
        show("saved");
        return;
      }
      if (r?.status === 401) void bounceIfSuspended();
      /* refused or offline: this switch goes back, unless he has flipped it again since */
      setPrefs((p) => (p[event][ch] === !was ? { ...p, [event]: { ...p[event], [ch]: was } } : p));
      show("failed");
    });
  };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="settings" subtabs={[c.tab]} activeSub={0} />

      <main data-lang-fade className="mx-auto max-w-[1100px] px-5 py-8 md:px-10">
        <SettingsTop page="notif" />

        {/* the mock-up's table card (themes-account.js:599-613): 28px corners, a thin line, rising in as the page opens */}
        <section className="overflow-hidden rounded-[28px] border border-fg/10 bg-card animate-[fadeIn_0.5s_cubic-bezier(.22,1,.36,1)_both]">
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-4 sm:px-[22px] sm:py-5">
            <p className="text-[13px] text-muted">{c.hint}</p>
            {status === "failed" && <p role="alert" className="text-sm font-semibold text-rose-600">{c.failed}</p>}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1.5 border-t border-fg/10 bg-soft px-3.5 py-[11px] text-[12.5px] font-semibold text-muted sm:gap-2 sm:px-[22px]">
            <span className="flex flex-wrap items-center gap-2.5">
              {c.type}
              {/* "Saved": a green pill with a tick that slides in beside the heading for a moment after each switch */}
              <span
                role="status"
                className={`inline-flex items-center gap-1.5 rounded-full bg-[#e3f2ea] px-[11px] py-[5px] text-xs font-semibold text-[#1f7a4d] transition-[opacity,transform] duration-300 ${status === "saved" || status === "savedLocal" ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"}`}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4.5 12.5l5 5L19.5 7" />
                </svg>
                {status === "saved" || status === "savedLocal" ? c.saved : ""}
              </span>
            </span>
            {NOTIFY_CHANNELS.map((ch) => (
              <span key={ch} className={`${colW[ch]} flex flex-col items-center text-center`}>
                <span className="flex items-center justify-center gap-1.5" title={c[ch]}>
                  {channelIcons[ch]}
                  {/* on a phone only the icons show */}
                  <span className="hidden sm:inline">{c[ch]}</span>
                </span>
                {/* WhatsApp is not built yet: the whole column waits */}
                {!NOTIFY_EVENTS.some((e) => notifyLive(e, ch)) && <span className="block text-[10px] font-semibold text-primary">{c.soon}</span>}
              </span>
            ))}
          </div>

          {phase === "failed" ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-t border-fg/10 px-3.5 py-6 text-sm sm:px-[22px]">
              <span className="text-muted">{c.loadFailed}</span>
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-xl px-4 py-2 font-semibold text-primary ring-1 ring-primary/30 hover:bg-primary/5">
                {c.retry}
              </button>
            </div>
          ) : (
            <ul aria-busy={phase === "loading"}>
              {phase === "loading" && <li className="sr-only" role="status">{c.loading}</li>}
              {NOTIFY_EVENTS.map((event, i) => (
                /* rows fade in one after another, 0.04s apart, and shade on hover */
                <li key={event} style={{ animationDelay: `${(0.04 * i).toFixed(2)}s` }} className="grid animate-[fadeIn_0.45s_cubic-bezier(.22,1,.36,1)_both] grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1.5 border-t border-fg/10 px-3.5 py-3 transition-colors duration-[250ms] hover:bg-soft sm:gap-2 sm:px-[22px] sm:py-[13px]">
                  <span className="flex items-center gap-[9px] text-[13px] font-medium sm:gap-3 sm:text-sm">
                    <TwoTone name={rowIcons[event]} />
                    <span>
                      {labels[event]}
                      {/* nothing can tell Dukkan about this event yet (no ratings or questions reach it) */}
                      {!NOTIFY_CHANNELS.some((ch) => notifyLive(event, ch)) && (
                        <span className="ms-2 inline-block rounded-full bg-primary/10 px-2 py-0.5 align-middle text-[10px] font-semibold text-primary">{c.soon}</span>
                      )}
                    </span>
                  </span>
                  {NOTIFY_CHANNELS.map((ch) =>
                    phase === "loading" ? (
                      /* nothing is shown as on or off before the server says which */
                      <span key={ch} className={`grid ${colW[ch]} place-items-center`}>
                        <span aria-hidden className="block h-6 w-[42px] animate-pulse rounded-full bg-fg/10 motion-reduce:animate-none" />
                      </span>
                    ) : !notifyLive(event, ch) ? (
                      /* "Coming soon": shown off and can't be flipped, whatever was saved for it */
                      <span key={ch} title={c.soon} className={`grid ${colW[ch]} cursor-not-allowed place-items-center`}>
                        <input type="checkbox" role="switch" checked={false} disabled readOnly className="sr-only" aria-label={`${labels[event]}: ${c[ch]} (${c.soon})`} />
                        <span aria-hidden className="relative h-6 w-[42px] rounded-full bg-fg/10">
                          <span className="absolute start-[3px] top-[3px] h-[18px] w-[18px] rounded-full bg-white/70 shadow" />
                        </span>
                      </span>
                    ) : (
                      /* the mock-up's switch: orange when on (its Liquid Glass switch, wip/glass-switch.js), 42 by 24, the knob
                         springs across.
                         PARITY: use <Switch> (the shared glass switch, build-shared-2026-12-13) once merged. */
                      <label key={ch} className={`grid ${colW[ch]} cursor-pointer place-items-center`}>
                        <input type="checkbox" role="switch" checked={prefs[event][ch]} onChange={() => toggle(event, ch)} className="peer sr-only" aria-label={`${labels[event]}: ${c[ch]}`} />
                        <span aria-hidden className="relative h-6 w-[42px] rounded-full bg-[#ebe4da] transition-colors duration-300 peer-checked:bg-brand peer-focus-visible:shadow-[0_0_0_3px_rgba(230,119,38,.3)] peer-checked:[&>span]:translate-x-[18px] rtl:peer-checked:[&>span]:-translate-x-[18px]">
                          <span className="absolute start-[3px] top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform duration-[350ms] ease-[cubic-bezier(.34,1.56,.64,1)]" />
                        </span>
                      </label>
                    ),
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
