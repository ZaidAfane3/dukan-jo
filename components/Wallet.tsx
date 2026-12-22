"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { dateLocale } from "./content";
import { usePageTitle } from "./pageTitle";
import { merchantCall, onServer } from "./merchantApi";
import { loadSetup, saveSetup, type SavedSetup } from "./setup";
import { PAYMENTS } from "./safeOrder";
import { storePays, usePublicSettings } from "./platformPublic";
import { cardFromWallet } from "./walletCard";
import { sendNow } from "./serverSync";
import { cleanOrder, parseList, storeToday } from "./records";
import { demoActive } from "./demoSandbox";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { dayNumberOfKey, dayNumberStart } from "./jordanTime";
import { collectInPeriod, fromFils, orderAt, toFils, type CountedOrder } from "./storeNumbers";
import { BastahLogo } from "./BastahLogo";
import { BASTAH_B } from "./bastahLogoArt";
import { DateRangePicker } from "./dash/DatePicker";
import { CLIQ_LEVEL, levelOf, deliveredText, ordersText, thresholdsOf, type WalletData, type WalletPay, type WalletRow } from "./bastahCard";
import { growIn, Icon, IC, Line, money, reduced, shrinkOut, TICK, wait, WalletGlyph, WalletToast, X_PATH, type Lang, type WalletToastMsg } from "./walletBits";
import "./wallet.css";
import { EmptyState } from "./dash/EmptyState";

/* The merchant's Wallet («المحفظة»): his store's money, as the owner approved it on 12 Dec 2026 (the mock-up
   redesign/wip/payments.js, its words word for word). Customers pay him directly; Bastah never holds their money. His
   Bastah Card rises with his delivered orders (the Silver card opens CliQ for his customers). Every number comes from
   the server (GET /api/wallet, server/wallet.ts); in the tour, or for a guest, the page shows his store with nothing in
   it.

   Motion: the pop-ups grow out of the button that opened them and shrink back into it; transform and opacity only, plain fades with reduced motion. The card never moves: only its shine follows the
   cursor. */

type Per = "month" | "day";
type Range = { from: string; to: string } | null;
type Tab = "all" | WalletPay;

/* the four ways to pay, in the mock-up's order; card and Apple Pay are coming soon, not tied to the cards */
type MethodKey = "cash" | "cliq" | "card" | "applepay";
const LOGOS: Record<Exclude<MethodKey, "cash">, string> = { cliq: "/logos/cliq.png", card: "/logos/visa.png", applepay: "/logos/applepay.png" };

const LEVEL_KEYS = ["orange", "silver", "gold", "black"] as const;

function words(lang: Lang) {
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  return {
    t,
    method: (k: MethodKey) =>
      ({
        cash: { name: t("الدفع عند الاستلام", "Cash on delivery"), how: t("يدفع العميل نقدًا عند وصول الطلب.", "Customers pay cash when the order arrives.") },
        cliq: { name: t("كليك", "CliQ"), how: t("يحوّل العميل المبلغ عبر كليك.", "The customer transfers the amount with CliQ.") },
        card: { name: t("بطاقة", "Card"), how: t("Visa وMastercard على صفحة الدفع.", "Visa and Mastercard at checkout.") },
        applepay: { name: "Apple Pay", how: t("يدفع العميل من جوال آيفون بلمسة.", "Customers pay from their iPhone with one touch.") },
      })[k],
    level: (i: number) =>
      [
        { sh: t("بنفسجي", "Purple"), adj: t("البنفسجية", "Purple"), card: t("البطاقة البنفسجية", "the Purple card"), Card: t("البطاقة البنفسجية", "The Purple card") },
        { sh: t("فضي", "Silver"), adj: t("الفضية", "Silver"), card: t("البطاقة الفضية", "the Silver card"), Card: t("البطاقة الفضية", "The Silver card") },
        { sh: t("ذهبي", "Gold"), adj: t("الذهبية", "Gold"), card: t("البطاقة الذهبية", "the Gold card"), Card: t("البطاقة الذهبية", "The Gold card") },
        { sh: t("ملكي", "Royal"), adj: t("الملكية", "Royal"), card: t("البطاقة الملكية", "the Royal card"), Card: t("البطاقة الملكية", "The Royal card") },
      ][i],
    jod: t("د.أ", "JOD"),
  };
}
type W = ReturnType<typeof words>;


/* ---------- the period ---------- */
const monthStart = (today: string) => `${today.slice(0, 7)}-01`;
type Period = ReturnType<typeof periodOf>;
function periodOf(per: Per, range: Range, today: string) {
  if (range) return { from: range.from, to: range.to, kind: range.from === range.to ? (range.from === today ? ("day" as const) : ("date" as const)) : ("range" as const) };
  return per === "day" ? { from: today, to: today, kind: "day" as const } : { from: monthStart(today), to: today, kind: "month" as const };
}
/* the day a year after a Jordan day (a range's longest end): "2025-03-04" → "2026-03-03" */
const yearAfter = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 364 * 86_400_000).toISOString().slice(0, 10);
/* a Jordan day ("2026-12-12") written in the page's language; noon UTC keeps it on its own day */
const dayDate = (iso: string) => new Date(`${iso}T12:00:00Z`);

/* ---------- the store's card (the CSS-drawn brushed metal; never moves, only its shine follows the cursor) ---------- */
const BRUSH = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='800' height='500' preserveAspectRatio='none'><filter id='b' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.006 1.3' numOctaves='2' seed='7' stitchTiles='stitch'/><feColorMatrix type='matrix' values='0 0 0 1.1 -0.05  0 0 0 1.1 -0.05  0 0 0 1.1 -0.05  0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#b)'/></svg>",
)}")`;

/* the box a <use href="#dc-mark"> draws in: the size of the B's own ink (x 9.5 to 61, y -78 to 12 of its box), from 0 0,
   so the symbol fills it: the card's big faded watermark B in its corner */
const MARK_VIEW = "0 0 51.5 90";

/** The card's shared shapes, once on the page: Bastah's B (components/bastahLogoArt.ts, framed to its ink for the
    watermark; filled in the CSS `color` its <svg> sets, wallet.css), contactless, the EMV chip */
function CardDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden focusable="false">
      <defs>
        <symbol id="dc-mark" viewBox="9.5 -78 51.5 90">
          <path d={BASTAH_B} fill="currentColor" fillRule="evenodd" />
        </symbol>
        <linearGradient id="dc-chip-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e3a6" />
          <stop offset=".28" stopColor="#d9b65f" />
          <stop offset=".5" stopColor="#f3dc98" />
          <stop offset=".72" stopColor="#c89f48" />
          <stop offset="1" stopColor="#e8cc80" />
        </linearGradient>
        <linearGradient id="dc-chip-sheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".45" />
          <stop offset=".45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#6b4a12" stopOpacity=".18" />
        </linearGradient>
        <linearGradient id="dc-chip-pad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9cd84" />
          <stop offset="1" stopColor="#cfa954" />
        </linearGradient>
        <symbol id="dc-chip" viewBox="0 0 50 39">
          <rect x=".5" y=".5" width="49" height="38" rx="6.5" fill="url(#dc-chip-gold)" />
          <g fill="none" stroke="#7d5a1f" strokeOpacity=".75" strokeWidth=".9">
            <path d="M.5 13.2H16.5M.5 25.8H16.5M33.5 13.2H49.5M33.5 25.8H49.5" />
            <path d="M16.5 .5V38.5M33.5 .5V38.5" />
            <path d="M16.5 19.5H11M33.5 19.5H39" />
            <path d="M25 .5V10.5M25 28.5V38.5" />
          </g>
          <rect x="18.5" y="10.5" width="13" height="18" rx="3.2" fill="url(#dc-chip-pad)" stroke="#7d5a1f" strokeOpacity=".75" strokeWidth=".9" />
          <g fill="none" stroke="#fff6d8" strokeOpacity=".45" strokeWidth=".6">
            <path d="M1.2 14.1H16M1.2 26.7H16M34 14.1H48.8M34 26.7H48.8M17.4 1.2V38" />
          </g>
          <rect x=".5" y=".5" width="49" height="38" rx="6.5" fill="url(#dc-chip-sheen)" />
          <rect x=".5" y=".5" width="49" height="38" rx="6.5" fill="none" stroke="#7a5719" strokeOpacity=".45" strokeWidth=".8" />
        </symbol>
      </defs>
    </svg>
  );
}

function BastahCard({ level, w, store, mini = false, onOpen, expanded }: { level: number; w: W; store?: { name: string; number: string }; mini?: boolean; onOpen?: (btn: HTMLElement) => void; expanded?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  /* the shine follows the cursor while it moves over the card, and fades when it leaves (not with reduced motion) */
  const move = (e: React.PointerEvent) => {
    const c = ref.current;
    if (!c || mini || reduced()) return;
    const r = c.getBoundingClientRect();
    c.classList.add("is-lit");
    c.style.setProperty("--mx", `${(30 + ((e.clientX - r.left) / r.width) * 40).toFixed(1)}%`);
  };
  const leave = () => {
    ref.current?.classList.remove("is-lit");
    ref.current?.style.setProperty("--mx", "50%");
  };
  /* the store number, all 5 digits, on the card (owner, 14 Dec 2026); the tour and a guest have none: five zeros */
  const digits = (store?.number ?? "").replace(/\D/g, "").padStart(5, "0");
  return (
    <div className="dc-wrap">
      <div
        ref={ref}
        className={`dc-card dc-${LEVEL_KEYS[level]}`}
        style={{ "--dc-brush": BRUSH } as React.CSSProperties}
        onPointerMove={move}
        onPointerLeave={leave}
        {...(mini
          ? { "aria-hidden": true }
          : onOpen
            ? {
                /* the hero card opens the card's progress pop-up, as the ring button above does */
                role: "button",
                tabIndex: 0,
                "aria-haspopup": "dialog" as const,
                "aria-expanded": !!expanded,
                "aria-label": `${w.t("بطاقة بسطة ", "Bastah Card, ")}${w.level(level).sh} · ${store?.name ?? ""}. ${w.t("اعرض تقدّم بطاقتك", "Show your card progress")}`,
                onClick: (e: React.MouseEvent<HTMLDivElement>) => onOpen(e.currentTarget),
                onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  onOpen(e.currentTarget);
                },
              }
            : { role: "img", "aria-label": `${w.t("بطاقة بسطة ", "Bastah Card, ")}${w.level(level).sh} · ${store?.name ?? ""}` })}
      >
        <div className="dc-shine" />
        <div className="dc-edge" />
        <svg className="dc-wm" viewBox={MARK_VIEW} aria-hidden focusable="false">
          <use href="#dc-mark" />
        </svg>
        <div className="dc-in">
          <div className="dc-row">
            {/* Bastah's full logo in one colour, the card's own ink: the brushed-metal cards are no brand surface, so
                the one-colour file (components/BastahLogo.tsx); never under 40px, the full logo's smallest size */}
            <span className="dc-logo">
              {/* the small cards (the level ladder) show only the B at the card's own scale: the 40px full logo filled
                  them (owner, 16 Dec 2026: "why the big Bastah above them") */}
              {mini ? <BastahLogo variant="mark" tone="one-colour" height="11cqw" hidden /> : <BastahLogo tone="one-colour" height="max(40px, 11cqw)" hidden />}
            </span>
            {/* no contactless mark on the card (owner, 16 Dec 2026) */}
          </div>
          <div className="dc-chip">
            <svg viewBox="0 0 50 39" aria-hidden>
              <use href="#dc-chip" />
            </svg>
          </div>
          {!mini && (
            <div className="dc-bot">
              <div className="dc-num dc-em">•••• {digits}</div>
              <div className="dc-row">
                <span className="dc-holder dc-em">{store?.name}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- the page ---------- */

/** What the page shows with no server to ask (the tour, a guest): the store, and nothing in it yet */
function emptyWallet(from: string, to: string, today: string): WalletData {
  return {
    store: { name: loadSetup()?.name ?? "", number: "" },
    settings: SETTING_DEFAULTS.bastah_card,
    level: { delivered: 0, index: 0, cliqOpen: false, kept: false },
    period: { from, to, today, sales: 0, byPay: { cash: 0, cliq: 0, card: 0 }, cashToCollect: 0 },
    pays: ["cash"],
    rows: [],
    rowsCut: 0,
    now: Date.now(),
  };
}

/** What the platform tour shows: the made-up store's own store orders (demoData.ts), worked out the way the server works
    out a real store's (server/wallet.ts): what customers paid on each delivered order; cash orders placed in the period
    and still on their way at its end, never one already a sale in it, are money to collect (storeNumbers collectInPeriod,
    Reports' Payments rule). Every sum in whole fils. */
export function tourWallet(from: string, to: string, today: string): WalletData {
  const w = emptyWallet(from, to, today);
  let orders: NonNullable<ReturnType<typeof cleanOrder>>[];
  try {
    orders = parseList(localStorage.getItem("seen-orders"), cleanOrder).filter((o) => o.channel === 1);
  } catch {
    return w;
  }
  const now = Date.now();
  const dayOf = (t: number) => storeToday(new Date(t));
  const inPeriod = (t: number) => dayOf(t) >= from && dayOf(t) <= to;
  /* the period's end: the end of its last day, or now for one running to today */
  const end = Math.min(now, dayNumberStart((dayNumberOfKey(to) ?? 0) + 1));
  const delivered = orders.filter((o) => o.status === "delivered").length;
  const index = levelOf(delivered, w.settings);
  const rows: WalletRow[] = [];
  const f = { sales: 0, collect: 0, cash: 0, cliq: 0, card: 0 };
  for (const o of [...orders].sort((a, b) => b.created - a.created)) {
    const pay = o.pay ?? "cash";
    const sold = o.status === "delivered" && inPeriod(o.doneAt ?? o.created);
    if (sold) {
      f.sales += toFils(o.total);
      f[pay] += toFils(o.total);
    }
    if (o.status !== "cancelled" && inPeriod(o.created)) rows.push({ n: o.id, customer: o.customer, pay, amount: o.total, ...(o.status === "refunded" ? { back: true as const } : {}), at: o.created });
    /* the tour's orders keep no history: as they are now, before the period's end (orderAt) */
    if (pay === "cash" && collectInPeriod(inPeriod(o.created), sold, orderAt({ ...o, channel: 1 } as unknown as CountedOrder, end))) f.collect += toFils(o.total);
  }
  const cliqOpen = index >= CLIQ_LEVEL;
  const chosen = loadSetup()?.pays ?? ["cash"];
  return {
    ...w,
    level: { delivered, index, cliqOpen, kept: false },
    period: { ...w.period, sales: fromFils(f.sales), cashToCollect: fromFils(f.collect), byPay: { cash: fromFils(f.cash), cliq: fromFils(f.cliq), card: fromFils(f.card) } },
    pays: chosen.filter((p): p is "cash" | "cliq" => p === "cash" || (p === "cliq" && cliqOpen)),
    rows,
    now,
  };
}

/* the card pop-up, and the button it grows out of (null: closed) */
type Modal = { btn: HTMLElement | null } | null;

export function Wallet() {
  const { lang } = usePrefs();
  const w = useMemo(() => words(lang), [lang]);
  const t = w.t;
  usePageTitle(t("المحفظة", "Wallet"));
  const loc = dateLocale(lang);

  const [today, setToday] = useState(() => storeToday());
  const [per, setPer] = useState<Per>("month");
  const [range, setRange] = useState<Range>(null);
  const [rangeOpen, setRangeOpen] = useState(false);
  /* the period whose figures are on screen: the heading, the figures and the table's period always name the same one,
     so while a new period loads (or if it fails) everything still speaks of the last one that came back */
  const [shown, setShown] = useState<Period | null>(null);
  const p = shown ?? periodOf(per, range, today);
  const [data, setData] = useState<WalletData | null>(null);
  const [failed, setFailed] = useState(false);
  /* only the latest request's answer counts: a quick daily → monthly switch never writes the daily answer last */
  const asked = useRef(0);
  const [tab, setTab] = useState<Tab>("all");
  const [modal, setModal] = useState<Modal>(null);

  const load = useCallback(async () => {
    const day = storeToday();
    setToday(day);
    const q = periodOf(per, range, day);
    const n = ++asked.current;
    if (!onServer()) {
      setShown(q);
      return setData(demoActive() ? tourWallet(q.from, q.to, day) : emptyWallet(q.from, q.to, day));
    }
    const r = await merchantCall(`/api/wallet?from=${q.from}&to=${q.to}`, "GET");
    if (n !== asked.current) return;
    if (r?.status === 200 && r.data.wallet) {
      setFailed(false);
      setShown(q);
      const wd = r.data.wallet as WalletData;
      setData(wd);
      /* the other pages' card (CliQ open or not) follows this fresh answer, so reaching Silver opens CliQ everywhere */
      cardFromWallet(!!wd.level.cliqOpen, thresholdsOf(wd.settings)[CLIQ_LEVEL] - wd.level.delivered);
    } else setFailed(true);
  }, [per, range]);
  useEffect(() => {
    void load();
  }, [load]);

  /* the period's name, in the title and in the figures' labels */
  /* the mock-up's names: «السبت 12 ديسمبر 2026» (no comma after the day), a picked day "Dec 12, 2026", a range in one
     month «1 – 5 ديسمبر 2026» / "Dec 1 – 5, 2026" */
  const part = (iso: string, o: Intl.DateTimeFormatOptions) => dayDate(iso).toLocaleDateString(loc, { ...o, timeZone: "UTC" });
  const dayN = (iso: string) => String(dayDate(iso).getUTCDate());
  const monthName = (iso: string) => part(iso, { month: lang === "ar" ? "long" : "short" });
  const yearN = (iso: string) => String(dayDate(iso).getUTCFullYear());
  const longDay = (iso: string) => (lang === "ar" ? `${dayN(iso)} ${monthName(iso)} ${yearN(iso)}` : `${monthName(iso)} ${dayN(iso)}, ${yearN(iso)}`);
  const sameMonth = p.from.slice(0, 7) === p.to.slice(0, 7);
  const periodName =
    p.kind === "month"
      ? part(p.from, { month: "long", year: "numeric" })
      : p.kind === "day"
        ? lang === "ar"
          ? `${part(p.from, { weekday: "long" })} ${longDay(p.from)}`
          : `${part(p.from, { weekday: "long" })} ${dayN(p.from)} ${part(p.from, { month: "long" })} ${yearN(p.from)}`
        : p.kind === "date"
          ? longDay(p.from)
          : sameMonth
            ? lang === "ar"
              ? `${dayN(p.from)} – ${dayN(p.to)} ${monthName(p.to)} ${yearN(p.to)}`
              : `${monthName(p.from)} ${dayN(p.from)} – ${dayN(p.to)}, ${yearN(p.to)}`
            : `${longDay(p.from)} – ${longDay(p.to)}`;
  const title =
    lang === "ar"
      ? `المبيعات ${p.kind === "month" ? "لشهر " : p.kind === "range" ? "للفترة " : "ليوم "}${periodName}`
      : `Sales for ${periodName}`;
  const when = p.kind === "day" ? t("اليوم", "today") : p.kind === "month" ? t("هذا الشهر", "this month") : p.kind === "date" ? `${t("في ", "on ")}${longDay(p.from)}` : t("في هذه الفترة", "in this period");

  const d = data;
  /* a link to the ways to pay (#wl-methods: the "a way to pay was switched off" notice, the not-ready-to-sell lists):
     that part is drawn only once the wallet has answered, after the browser looked for it, so the page scrolls to it then
     (once) */
  const toMethods = useRef(false);
  useEffect(() => {
    if (!d || toMethods.current) return;
    toMethods.current = true;
    if (window.location.hash === "#wl-methods") document.getElementById("wl-methods")?.scrollIntoView({ block: "start" });
  }, [d]);
  const level = d?.level.index ?? 0;
  const settings = d?.settings ?? SETTING_DEFAULTS.bastah_card;
  const steps = thresholdsOf(settings);
  const delivered = d?.level.delivered ?? 0;
  const next = level < 3 ? steps[level + 1] : null;
  const pct = next ? Math.min(100, (delivered / next) * 100) : 100;
  const leftText = next === null ? t("وصلت إلى أعلى بطاقة", "You're on the highest card") : delivered >= next ? `${t("وصلت إلى ", "You reached ")}${w.level(level + 1).card}` : `${ordersText(next - delivered, lang)}${t(" حتى ", " to ")}${w.level(level + 1).card}`;

  const open = (btn: HTMLElement | null) => setModal({ btn });

  /* the level-up replay on the page (a preview: nothing is saved): the hero card shows Silver, the page scrolls to the
     ways to pay and CliQ's tile opens and switches on, then all of it goes back as it is after a few seconds */
  const [fresh, setFresh] = useState<Fresh>("idle");
  const replayed = useCallback(async () => {
    const m = document.querySelector(".wl-methods");
    const still = reduced();
    m?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
    if (!still) await wait(750);
    setFresh("opening");
    await wait(still ? 0 : 600);
    setFresh("done");
    await wait(4000);
    setFresh("idle");
  }, []);

  /* a short toast (a way to pay switched on or off, or refused) */
  const [toast, setToast] = useState<WalletToastMsg | null>(null);
  const toastTimer = useRef(0);
  const say = useCallback((m: WalletToastMsg) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  /* a way to pay switched on or off right here, as on Delivery options (Ways to pay): saved in his setup (`pays`) and sent
     to the server, which holds a live store to keep one way to pay (app/api/store PUT "not-ready"). The last one on
     can't be switched off (the mock-up's words). Card and Apple Pay are coming soon and CliQ opens with the Silver card,
     so only the open ones have a switch. */
  const platform = usePublicSettings();
  const flipping = useRef(false);
  const flip = async (k: "cash" | "cliq") => {
    if (!d || flipping.current || !onServer()) return;
    const on = d.pays.includes(k);
    const name = w.method(k).name;
    if (on && d.pays.filter((p) => p === "cash" || p === "cliq").length <= 1)
      return say({ title: t("اترك طريقة دفع واحدة على الأقل", "Keep at least one payment method on"), sub: t("وإلا لن يستطيع عملاؤك الدفع.", "Otherwise your customers can't pay."), bad: true });
    flipping.current = true;
    const cur = loadSetup();
    const base: SavedSetup = cur ?? { name: "", description: "", color: "#ae72ff", phone: "", slug: "", done: Array.from({ length: 6 }, () => false), product: null, shipping: null };
    const chosen = base.pays ?? storePays(platform);
    saveSetup({ ...base, pays: PAYMENTS.filter((p) => (p === k ? !on : chosen.includes(p))) });
    const was = d.pays;
    setData((x) => (x ? { ...x, pays: on ? x.pays.filter((p) => p !== k) : PAYMENTS.filter((p) => p === k || x.pays.includes(p)) } : x));
    say(
      on
        ? { title: `${t("أُوقفت ", "Turned off: ")}${name}`, sub: t("لن تظهر لعملائك عند الدفع.", "Customers won't see it at checkout.") }
        : { title: `${t("فُعّلت ", "Turned on: ")}${name}`, sub: t("تظهر لعملائك عند الدفع.", "Customers see it at checkout.") },
    );
    const sent = await sendNow();
    flipping.current = false;
    if (sent === "refused") {
      /* the server kept the old ways to pay: put them back here too */
      const now = loadSetup() ?? base;
      const rest: SavedSetup = { ...now };
      delete rest.pays;
      saveSetup(base.pays ? { ...rest, pays: base.pays } : rest);
      setData((x) => (x ? { ...x, pays: was } : x));
      say({ title: t("لم يُحفظ التغيير", "The change wasn't saved"), sub: t("وإلا لن يستطيع عملاؤك الدفع.", "Otherwise your customers can't pay."), bad: true });
    }
  };

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="wallet" subtabs={[t("المحفظة", "Wallet")]} activeSub={0} />
      <CardDefs />
      <main data-lang-fade className="wl mx-auto max-w-[1720px] space-y-7 px-5 py-8 md:px-10">
        {/* the head: the page's name and the round button (the card's progress) */}
        <div className="wl-head">
          <div>
            {/* PARITY: use PageHead */}
            <p className="wl-eyebrow">
              <WalletGlyph />
              {t("المحفظة", "Wallet")}
            </p>
            <h1 className="wl-title">
              {t("أموال متجرك، ", "Your store's money, ")}
              <em>{t("بوضوح", "clearly")}</em>
            </h1>
            <p className="wl-sub">{t("كل ما دفعه عملاؤك، وبأي طريقة دفعوا.", "Everything your customers paid, and how they paid.")}</p>
          </div>
          <div className="wl-hbtns">
            <RingButton
              pct={pct}
              lang={lang}
              tip={`${t("تقدّم بطاقتك: ", "Your card progress: ")}${leftText}`}
              expanded={!!modal}
              onClick={(e) => open(e.currentTarget)}
            />
          </div>
        </div>

        {failed && (
          <p role="alert" className="rounded-xl bg-amber-500/15 px-4 py-3 text-sm font-medium text-amber-900">
            {d
              ? t("تعذّر تحميل الفترة التي اخترتها، فالأرقام أدناه ما زالت للفترة السابقة. حاول مجددًا بعد قليل.", "The period you picked couldn't load, so the figures below are still for the previous one. Try again in a moment.")
              : t("تعذّر تحميل المحفظة الآن. حاول مجددًا بعد قليل.", "Your Wallet couldn't load right now. Try again in a moment.")}{" "}
            <button type="button" className="font-bold underline underline-offset-2" onClick={() => void load()}>
              {t("حاول مجددًا", "Try again")}
            </button>
          </p>
        )}

        {!d ? (
          !failed && <div className="wl-panel h-[420px] animate-pulse" aria-busy="true" />
        ) : (
          <>
            {/* the store's card beside the period's money */}
            <section className="wl-panel wl-hero">
              <div className="wl-hero-top">
                <div className="wl-own">
                  <BastahCard level={fresh === "idle" ? level : Math.max(level, CLIQ_LEVEL)} w={w} store={d.store} expanded={!!modal} onOpen={open} />
                  <p className="wl-own-cap">
                    <b>{w.level(fresh === "idle" ? level : Math.max(level, CLIQ_LEVEL)).Card}</b>
                    <span> · {deliveredText(fresh === "idle" ? delivered : Math.max(delivered, steps[CLIQ_LEVEL]), lang)}</span>
                  </p>
                </div>
                <div className="wl-sum">
                  <div className="wl-sum-head">
                    <h2>{title}</h2>
                    <PeriodControls
                      w={w}
                      per={per}
                      range={range}
                      today={today}
                      open={rangeOpen}
                      setOpen={setRangeOpen}
                      pick={(x) => {
                        setPer(x);
                        setRange(null);
                      }}
                      pickRange={setRange}
                    />
                  </div>
                  <Figures w={w} d={d} when={when} />
                </div>
              </div>
            </section>

            <Methods w={w} d={d} lang={lang} flip={flip} fresh={fresh} />

            <Payments w={w} d={d} lang={lang} tab={tab} setTab={setTab} />
          </>
        )}
      </main>

      {modal && d && (
        <ModalHost
          modal={modal}
          w={w}
          d={d}
          lang={lang}
          close={() => setModal(null)}
          replayed={replayed}
        />
      )}
      {/* PARITY: use Toast */}
      <WalletToast msg={toast} />
    </div>
  );
}

/* ---------- the head's progress button: Home's small round button, its border a ring of the card's progress ---------- */
function RingButton({ pct, lang, tip, expanded, onClick }: { pct: number; lang: Lang; tip: string; expanded: boolean; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <button type="button" className="wl-hb is-ring" aria-haspopup="dialog" aria-expanded={expanded} aria-label={tip} data-tip={tip} onClick={onClick}>
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden>
        <circle cx="16" cy="16" r={r} fill="none" style={{ stroke: "rgb(var(--fg) / 0.1)" }} strokeWidth="2" />
        <circle
          cx="16"
          cy="16"
          r={r}
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={`${((c * pct) / 100).toFixed(1)} ${c.toFixed(1)}`}
          transform="rotate(-90 16 16)"
          style={{ stroke: "rgb(var(--brand))", ...(lang === "ar" ? { transform: "scaleX(-1) rotate(-90deg)", transformOrigin: "16px 16px" } : {}) }}
        />
        <path d="M11.3 11.7h9.4a1.3 1.3 0 0 1 1.3 1.3v6a1.3 1.3 0 0 1-1.3 1.3h-9.4A1.3 1.3 0 0 1 10 19v-6a1.3 1.3 0 0 1 1.3-1.3ZM10 15h12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/* ---------- «شهري / يومي» and the calendar button ---------- */
/* the calendar button opens the shared easyui-style date picker's start / end pair (components/dash/DatePicker.tsx;
   a day: the start alone, the same date in both) */
function PeriodControls({ w, per, range, today, open, setOpen, pick, pickRange }: {
  w: W; per: Per; range: Range; today: string; open: boolean; setOpen: (v: boolean) => void; pick: (p: Per) => void; pickRange: (r: Range) => void;
}) {
  const t = w.t;
  const tip = t("اختر يومًا أو فترة", "Pick a day or a range");
  const [from, setFrom] = useState(range?.from ?? "");
  const [to, setTo] = useState(range?.to ?? "");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    /* the date picker's calendar sits outside this box (on the page's body): a press in it keeps the popover open */
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && !(e.target as Element).closest?.(".dk-dp-pop") && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, setOpen]);
  /* a range is at most a year (the Wallet's answer refuses more than 400 days): a later end is brought back to a year
     after the start, the end field shows it and a line under the picker says so */
  const [capped, setCapped] = useState(false);
  const apply = (a: string, b: string) => {
    if (!a) return;
    let end = b && b >= a ? b : a;
    if (end > today) end = today;
    const most = yearAfter(a);
    setCapped(end > most);
    if (end > most) {
      end = most;
      setTo(end);
    }
    pickRange({ from: a, to: end });
  };
  return (
    <div className="wl-perw" ref={box}>
      <div className="wl-tabs" role="tablist" aria-label={t("الفترة", "Period")}>
        {(
          [
            ["month", t("شهري", "Monthly")],
            ["day", t("يومي", "Daily")],
          ] as const
        ).map(([k, label]) => {
          const on = !range && per === k;
          return (
            <button key={k} type="button" role="tab" aria-selected={on} className={on ? "on" : ""} onClick={() => pick(k)}>
              {label}
            </button>
          );
        })}
      </div>
      <button type="button" className={`wl-hb${range ? " on" : ""}`} aria-label={tip} data-tip={open ? undefined : tip} aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </button>
      {open && (
        <div className="wl-range" role="dialog" aria-label={tip}>
          <p>{tip}</p>
          {/* the shared date picker's pair (as the mock-up's data-dp-range on this pair): the start alone is one day */}
          <DateRangePicker
            start={from}
            end={to}
            min="2025-01-01"
            max={today}
            labels={{ start: t("بداية الفترة", "Start of the range"), end: t("نهاية الفترة", "End of the range") }}
            className="wl-dr"
            onChange={(r) => {
              setFrom(r.start);
              setTo(r.end);
              apply(r.start, r.end);
            }}
          />
          {capped && <p style={{ fontSize: 12, fontWeight: 500, color: "var(--w-muted)" }}>{t("الفترة سنة على الأكثر، فقصّرنا نهايتها.", "A range is a year at most, so its end was brought forward.")}</p>}
        </div>
      )}
    </div>
  );
}

/* ---------- the figures ---------- */
function Amount({ w, v }: { w: W; v: number; lang: Lang }) {
  const num = <b dir="ltr">{money(v)}</b>;
  const cur = <small className="cur">{w.jod}</small>;
  /* the currency first in both languages, as the mock-up writes it («د.أ 2,459.92» / "JOD 2,459.92") */
  return (
    <div className="wl-amt">
      {cur}
      {num}
    </div>
  );
}
function Figures({ w, d, when }: { w: W; d: WalletData; when: string }) {
  const t = w.t;
  const lang: Lang = t("ar", "en") as Lang;
  return (
    <div className="wl-figs">
      <div className="wl-fig big">
        <p className="wl-fl">
          <span>{`${t("مبيعاتك ", "Your sales ")}${when}`}</span>
        </p>
        <Amount w={w} v={d.period.sales} lang={lang} />
        <p className="wl-fn">{t("ما دفعه لك عملاؤك مباشرة", "What your customers paid you directly")}</p>
      </div>
      <div className="wl-fig">
        <p className="wl-fl">
          <span className="wl-fic">
            <Icon k="cash" />
          </span>
          <span>{t("يُحصَّل عند التوصيل", "Collected on delivery")}</span>
        </p>
        <Amount w={w} v={d.period.cashToCollect} lang={lang} />
        <p className="wl-fn">{t("طلبات نقدية لم تصل بعد", "Cash orders not delivered yet")}</p>
      </div>
    </div>
  );
}

/* ---------- the ways to pay ---------- */
const CashIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="rgb(var(--dk-good))" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={IC.cash.d[0]} />
  </svg>
);
function Logo({ k, small = false }: { k: MethodKey; small?: boolean }) {
  return <span className={`wl-logo${small ? " sm" : ""}${k === "cash" ? " cash" : ""}`} aria-hidden>{k === "cash" ? <CashIcon /> : <img src={LOGOS[k]} alt="" />}</span>;
}
function Methods({ w, d, lang, flip, fresh }: { w: W; d: WalletData; lang: Lang; flip: (k: "cash" | "cliq") => void; fresh: Fresh }) {
  const platform = usePublicSettings();
  const t = w.t;
  const total = d.period.byPay.cash + d.period.byPay.cliq + d.period.byPay.card;
  const need = d.settings.silver;
  const have = Math.min(need, d.level.delivered);
  const left = Math.max(0, need - have);
  const r = left % 100;
  const veilText =
    lang === "ar" ? (
      left === 1 ? "باقٍ طلب واحد لفتحه" : left === 2 ? "باقٍ طلبان لفتحه" : <>باقٍ <b>{left}</b> {r >= 3 && r <= 10 ? "طلبات" : "طلبًا"} لفتحه</>
    ) : left === 1 ? (
      <><b>1</b> more order to open it</>
    ) : (
      <><b>{left}</b> more orders to open it</>
    );
  const veilPlain = lang === "ar" ? (left === 1 ? "باقٍ طلب واحد لفتحه" : left === 2 ? "باقٍ طلبان لفتحه" : `باقٍ ${left} ${r >= 3 && r <= 10 ? "طلبات" : "طلبًا"} لفتحه`) : `${left} more ${left === 1 ? "order" : "orders"} to open it`;
  return (
    <section className="wl-panel wl-sec" aria-labelledby="wl-methods">
      <div className="wl-sec-head">
        <div>
          <h2 id="wl-methods">{t("طرق الدفع", "Payment methods")}</h2>
          <p>{t("الطرق المفعّلة تظهر لعملائك عند الدفع.", "The methods that are on show to your customers at checkout.")}</p>
        </div>
      </div>
      <div className="wl-methods">
        {(["cash", "cliq", "card", "applepay"] as const).map((k) => {
          const m = w.method(k);
          /* card (Visa / Mastercard) and Apple Pay: coming soon, not tied to the cards */
          if (k === "card" || k === "applepay")
            return (
              <div key={k} className="wl-m off soon" aria-disabled="true">
                <span className="wl-soon">{t("قريبًا!", "Coming soon!")}</span>
                <div className="wl-mt">
                  <Logo k={k} />
                  <span className="wl-sw" aria-hidden />
                </div>
                <b>{m.name}</b>
                <p>{m.how}</p>
              </div>
            );
          /* CliQ before the Silver card: a pale veil with its logo and the orders still to go; the tile keeps its size */
          /* the level-up replay («شاهد الترقية»): a preview of CliQ opening (its veil fades, its switch turns on, a Lavender
             ring), never a real change; the tile is locked again afterwards */
          if (k === "cliq" && !d.level.cliqOpen && fresh !== "done")
            return (
              <div key={k} data-mk="cliq" className={`wl-m off locked${fresh === "opening" ? " opening" : ""}`} aria-disabled="true">
                <span className="wl-veil" role="img" aria-label={`${m.name}: ${veilPlain}`}>
                  <img className="wl-vlogo" src={LOGOS.cliq} alt="" />
                  <span className="wl-vtx">{veilText}</span>
                  <span className="wl-vbar">
                    <i style={{ width: `${Math.round((have / need) * 100)}%` }} />
                  </span>
                </span>
                <div className="wl-mt">
                  <Logo k={k} />
                  <span className="wl-sw" aria-hidden />
                </div>
                <b>{m.name}</b>
                <p>{m.how}</p>
              </div>
            );
          /* a way Bastah has off for every store (Diwan): no switch, as on the Delivery page's ways to pay; turning it on
             here would say "on" while checkout never offers it */
          if (!(k === "cliq" && !d.level.cliqOpen) && !storePays(platform).includes(k))
            return (
              <div key={k} data-mk={k} className="wl-m off soon" aria-disabled="true">
                <span className="wl-soon">{t("قريبًا!", "Coming soon!")}</span>
                <div className="wl-mt">
                  <Logo k={k} />
                  <span className="wl-sw" aria-hidden />
                </div>
                <b>{m.name}</b>
                <p>{m.how}</p>
              </div>
            );
          const preview = k === "cliq" && !d.level.cliqOpen;
          const on = preview || d.pays.includes(k);
          const amount = d.period.byPay[k];
          const share = total ? Math.round((amount / total) * 100) : 0;
          return (
            <div key={k} data-mk={k} className={`wl-m${on ? "" : " off"}${preview ? " fresh" : ""}`}>
              <div className="wl-mt">
                <Logo k={k} />
                {/* flips right here (Space and Enter too: it is a button); the replay's preview switch does nothing */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={m.name}
                  className={`wl-sw${on ? " on" : ""}`}
                  disabled={preview || !onServer()}
                  onClick={() => flip(k)}
                />
              </div>
              <b>{m.name}</b>
              <p>{m.how}</p>
              <div className="wl-foot">
                <div className="wl-mv">
                  <span className="wl-num">
                    {`${w.jod} `}
                    <span dir="ltr">{money(amount)}</span>

                  </span>
                  <span dir="ltr">{share}%</span>
                </div>
                <i className="wl-bar">
                  <i style={{ width: `${share}%` }} />
                </i>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- the payments table ---------- */
/* "how long ago", in the mock-up's short words: «قبل 3 د», «قبل ساعة», «قبل ساعتين», «أمس», «قبل يومين» /
   "3 min ago", "1 h ago", "Yesterday", "2 days ago" */
function ago(ms: number, now: number, lang: Lang) {
  const ar = lang === "ar";
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 3600) {
    const m = Math.max(1, Math.round(s / 60));
    return ar ? `قبل ${m} د` : `${m} min ago`;
  }
  if (s < 86400) {
    const h = Math.round(s / 3600);
    return ar ? (h === 1 ? "قبل ساعة" : h === 2 ? "قبل ساعتين" : `قبل ${h} ${h <= 10 ? "ساعات" : "ساعة"}`) : `${h} h ago`;
  }
  const d = Math.round(s / 86400);
  if (d === 1) return ar ? "أمس" : "Yesterday";
  return ar ? (d === 2 ? "قبل يومين" : d <= 10 ? `قبل ${d} أيام` : `قبل ${d} يومًا`) : `${d} days ago`;
}
function Payments({ w, d, lang, tab, setTab }: { w: W; d: WalletData; lang: Lang; tab: Tab; setTab: (t: Tab) => void }) {
  const t = w.t;
  /* the tabs: everything, and each way to pay his card has opened (CliQ once it is open) */
  const tabs: [Tab, string][] = [["all", t("الكل", "All")], ["cash", w.method("cash").name], ...(d.level.cliqOpen ? ([["cliq", w.method("cliq").name]] as [Tab, string][]) : [])];
  const rows = d.rows.filter((r) => tab === "all" || r.pay === tab);
  const cell = (v: number) => (
    <span className="wl-num">
      {`${w.jod} `}
      <span dir="ltr">{money(v)}</span>

    </span>
  );
  return (
    <section className="wl-panel wl-sec" aria-labelledby="wl-pays">
      <div className="wl-sec-head">
        <div>
          <h2 id="wl-pays">{t("الدفعات", "Payments")}</h2>
          <p>{t("كل دفعة مع طلبها وطريقتها.", "Every payment with its order and its method.")}</p>
        </div>
        <div className="wl-tabs" role="tablist" aria-label={t("طريقة الدفع", "Payment method")}>
          {tabs.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="wl-tw">
        <table className="wl-tbl">
          <thead>
            <tr>
              <th>#</th>
              <th>{t("العميل", "Customer")}</th>
              <th>{t("الطريقة", "Method")}</th>
              <th className="end">{t("المبلغ", "Amount")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r) => (
                  <tr key={r.n} className="clk" onClick={() => (window.location.href = `/orders?open=${r.n}`)}>
                    <td className="muted">
                      <a href={`/orders?open=${r.n}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                        #{r.n}
                      </a>
                    </td>
                    <td>
                      <bdi>{r.customer}</bdi>
                      <div className="small">{ago(r.at, d.now, lang)}</div>
                    </td>
                    <td className="muted">
                      <span className="wl-paycell">
                        <Logo k={r.pay} small />
                        {w.method(r.pay).name}
                      </span>
                    </td>
                    <td className="end">
                      <span className={r.back ? "back" : undefined}>{cell(r.amount)}</span>
                      {r.back && <div className="small">{t("مسترجع", "Refunded")}</div>}
                    </td>
                  </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="none">
                  <EmptyState compact icon="coin" hint={t("لا دفعات بهذه الطريقة بعد.", "No payments with this method yet.")} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {/* the table keeps the period's newest orders (server/wallet.ts ROWS_MAX) and says how many it left out */}
      {tab === "all" && d.rowsCut > 0 && (
        <p className="mt-3 text-xs font-medium text-muted">
          {lang === "ar" ? `لا يظهر هنا ${ordersText(d.rowsCut, "ar")} من أوائل هذه الفترة.` : `${ordersText(d.rowsCut, "en")} from earlier in this period ${d.rowsCut === 1 ? "isn't" : "aren't"} shown here.`}
        </p>
      )}
    </section>
  );
}

/* ---------- the card pop-up ---------- */
function ModalHost({ modal, w, d, lang, close, replayed }: { modal: NonNullable<Modal>; w: W; d: WalletData; lang: Lang; close: () => void; replayed: () => void }) {
  const bd = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  useEffect(() => {
    if (bd.current && box.current) growIn(bd.current, box.current, modal.btn);
    box.current?.querySelector<HTMLElement>("[data-close]")?.focus({ preventScroll: true });
  }, [modal.btn]);
  /* the pop-up shrinks back into its button; `then` replaces the plain close and its focus return */
  const shut = useCallback(
    async (then?: () => void) => {
      if (closing.current || !bd.current || !box.current) return;
      closing.current = true;
      await shrinkOut(bd.current, box.current, modal.btn);
      if (then) return then();
      close();
      modal.btn?.focus({ preventScroll: true });
    },
    [close, modal],
  );
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void shut();
      }
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [shut]);
  const t = w.t;
  return (
    <div ref={bd} className="wl-modal" onMouseDown={(e) => e.target === bd.current && void shut()}>
      <div ref={box} className="wl-mbox" role="dialog" aria-modal="true" aria-labelledby="wl-mt-card">
        <div className="wl-mhead">
          <div>
            <p className="wl-lbl">{t("بطاقة بسطة", "Bastah Card")}</p>
            <h3 id="wl-mt-card">
              {t("بطاقتك الآن ", "You're on the ")}
              {w.level(d.level.index).adj}
              {t("", " card")}
            </h3>
          </div>
          <button type="button" className="wl-x" data-close aria-label={t("إغلاق", "Close")} onClick={() => void shut()}>
            <Line d={X_PATH} size={14} />
          </button>
        </div>
        <CardModal
          w={w}
          d={d}
          lang={lang}
          onReplayed={() =>
            void shut(() => {
              close();
              modal.btn?.focus({ preventScroll: true });
              replayed();
            })
          }
        />
      </div>
    </div>
  );
}

const RING_R = 58;
const RING_C = 2 * Math.PI * RING_R;
/* the level-up replay's stages on the page, after the card pop-up closed: CliQ's veil fading ("opening"), then its tile
   open and switched on with a short Lavender ring ("done"); "idle" when no replay is running */
type Fresh = "idle" | "opening" | "done";

function CardModal({ w, d, lang, onReplayed }: { w: W; d: WalletData; lang: Lang; onReplayed: () => void }) {
  const t = w.t;
  const steps = thresholdsOf(d.settings);
  /* «شاهد الترقية» replays reaching the Silver card (a preview, never a real change): what the pop-up draws meanwhile */
  const [show, setShow] = useState<{ lv: 0 | 1 | 2 | 3; n: number } | null>(null);
  /* the card it fades out from (drawn over the new one), the ring jumping without its sweep, the message, a replay running */
  const [fadeFrom, setFadeFrom] = useState<0 | 1 | 2 | 3 | null>(null);
  const [jump, setJump] = useState(false);
  const [msg, setMsg] = useState(false);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  /* set again on every mount: React's development mode mounts twice, and the first cleanup must not leave it false */
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  const lv = show?.lv ?? d.level.index;
  const n = show?.n ?? d.level.delivered;
  const nx = lv < 3 ? lv + 1 : null;
  const pct = nx !== null ? Math.min(100, (n / steps[nx]) * 100) : 100;
  /* the ring is drawn filled when the pop-up opens, as in the mock-up; it sweeps only in the replay */
  const left =
    nx === null ? t("وصلت إلى أعلى بطاقة", "You're on the highest card") : n >= steps[nx] ? `${t("وصلت إلى ", "You reached ")}${w.level(nx).card}` : `${ordersText(steps[nx] - n, lang)}${t(" حتى ", " to ")}${w.level(nx).card}`;

  /* from the Purple card one delivered order before Silver; the ring fills; Purple fades into Silver; «فُتح كليك تلقائيًا»;
     then the pop-up closes and the page shows CliQ opening (Wallet: `fresh`). Reduced motion: straight to Silver. */
  const replay = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(false);
    const silver = steps[CLIQ_LEVEL];
    const step = async (ms: number) => {
      await wait(ms);
      if (!alive.current) throw new Error("closed");
    };
    try {
      if (reduced()) {
        setJump(true);
        setShow({ lv: CLIQ_LEVEL, n: silver });
        setMsg(true);
        await step(1400);
      } else {
        setJump(true);
        setShow({ lv: 0, n: silver - 1 });
        await step(60);
        setJump(false);
        await step(640);
        setShow({ lv: 0, n: silver });
        await step(1200);
        /* the old card fades out over the new one; the ring starts again from nothing for the next card */
        setFadeFrom(0);
        setJump(true);
        setShow({ lv: CLIQ_LEVEL, n: 0 });
        await step(60);
        setJump(false);
        setShow({ lv: CLIQ_LEVEL, n: silver });
        await step(900);
        setFadeFrom(null);
        setMsg(true);
        await step(1500);
      }
      onReplayed();
    } catch {
      /* the pop-up was closed meanwhile */
    }
  };
  return (
    <>
      <div className="wl-lvtop">
        <div className="wl-stage">
          <div className="wl-fadew">
            <BastahCard level={lv} w={w} store={d.store} />
            {fadeFrom !== null && (
              <div className="wl-fadeold" aria-hidden>
                <BastahCard level={fadeFrom} w={w} store={d.store} />
              </div>
            )}
          </div>
        </div>
        <div className="wl-gauge">
          <div className="wl-ring" role="progressbar" aria-label={t("التقدّم إلى البطاقة التالية", "Progress to the next card")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <svg viewBox="0 0 140 140" width="140" height="140" aria-hidden>
              <circle cx="70" cy="70" r={RING_R} fill="none" style={{ stroke: "rgb(var(--soft))" }} strokeWidth="10" />
              <circle
                className="wl-arc"
                cx="70"
                cy="70"
                r={RING_R}
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                style={{ stroke: "rgb(var(--brand))", strokeDasharray: `${((RING_C * pct) / 100).toFixed(1)} ${RING_C.toFixed(1)}`, ...(jump ? { transition: "none" } : {}) }}
              />
            </svg>
            <span className="wl-ringn">
              <b>{n}</b>
              {nx !== null && <small>/ {steps[nx]}</small>}
            </span>
          </div>
          <b className="wl-left">{left}</b>
          <small className="wl-gn">{t("تُحسب الطلبات المُسلَّمة فقط.", "Only delivered orders count.")}</small>
          <div className="wl-next">
            {nx === null ? (
              <>
                <Icon k="check" size={20} />
                <span>{t("وصلت إلى أعلى بطاقة في بسطة.", "You've reached Bastah's top card.")}</span>
              </>
            ) : nx === CLIQ_LEVEL ? (
              <>
                <Logo k="cliq" small />
                <span>
                  {t("البطاقة الفضية تفتح ", "The Silver card turns on ")}
                  <b>{w.method("cliq").name}</b>
                  {t(" لعملائك تلقائيًا.", " for your customers by itself.")}
                </span>
              </>
            ) : (
              <span>
                {w.level(nx).Card}
                {t(": مزايا جديدة قريبًا.", ": new perks coming soon.")}
              </span>
            )}
          </div>
        </div>
      </div>
      <ol className="wl-path" aria-label={t("بطاقات بسطة الأربع", "The four Bastah Cards")} style={{ "--f": lv / 3 } as React.CSSProperties}>
        {[0, 1, 2, 3].map((k) => {
          const st = k < lv ? "done" : k === lv ? "cur" : k === lv + 1 ? "nx" : "lock";
          return (
            <li key={k} className={`wl-stop ${st}`}>
              <span className="wl-stop-c">
                <BastahCard level={k} w={w} mini />
                {st !== "nx" && <span className="wl-stop-b">{st === "lock" ? <Icon k="lock" size={13} /> : <Line d={TICK} size={12} />}</span>}
              </span>
              <b>
                {w.level(k).sh}
                {st === "cur" && <span className="wl-you">{t("بطاقتك", "Your card")}</span>}
              </b>
              <small>{k ? ordersText(steps[k], lang) : t("البداية", "The start")}</small>
              <small className="m">{k === CLIQ_LEVEL ? `${t("تفتح ", "Opens ")}${w.method("cliq").name}` : k === 0 ? `${t("تفتح ", "Opens ")}${w.method("cash").name}` : t("مزايا قريبًا", "Perks coming soon")}</small>
              <span className="sr-only">{st === "done" || st === "cur" ? t("وصلت إليها", "Reached") : st === "nx" ? t("التالية", "Next") : t("مقفلة", "Locked")}</span>
            </li>
          );
        })}
      </ol>
      <div className="wl-mfoot">
        <p>
          {t(
            "تعلو بطاقتك كلما سلّمت طلبات أكثر: البطاقة الفضية تفتح كليك لعملائك بنفسها، والبطاقات الأعلى تحمل مزايا قريبًا.",
            "Your card rises as you deliver more orders: the Silver card turns on CliQ for your customers by itself, and the higher cards bring perks soon.",
          )}
        </p>
        {/* «شاهد الترقية»: only while CliQ is still closed for him, since what it shows is CliQ opening with Silver */}
        {!d.level.cliqOpen && (
          <div className="wl-lvact">
            <p className={`wl-lvmsg${msg ? " on" : ""}`} role="status" aria-live="polite">
              {msg && (
                <>
                  <Icon k="check" size={20} />
                  <span>{t("فُتح كليك تلقائيًا — صار عملاؤك يدفعون بكليك", "CliQ is now on — your customers can pay with CliQ")}</span>
                </>
              )}
            </p>
            <button type="button" className="wl-lvbtn" disabled={busy} onClick={() => void replay()}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              {t("شاهد الترقية", "Watch the level-up")}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
