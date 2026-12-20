"use client";

import { CopyGlyph, CopyStatus, useCopyFeedback } from "@/components/CopyButton";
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
import { CLIQ_LEVEL, commissionOf, levelOf, daysText, deliveredText, hoursText, ordersText, rateText, thresholdsOf, type WalletData, type WalletPay, type WalletRow } from "./commission";
import { Bank, FILE_MAX, growIn, Icon, IC, Line, money, payByText, reduced, shrinkOut, TICK, TT, wait, WalletGlyph, WalletToast, X_PATH, ZIG_POINTS, type IconKey, type Lang, type WalletToastMsg } from "./walletBits";
import Link from "next/link";
import "./wallet.css";
import { EmptyState } from "./dash/EmptyState";

/* The merchant's Wallet («المحفظة»): his store's money, as the owner approved it on 12 Dec 2026 (the mock-up
   redesign/wip/payments.js, its words word for word). Customers pay him directly; Bastah never holds their money. He owes
   Bastah a commission on each delivered order, paid within the hours Diwan set, and his Bastah Card rises with his
   delivered orders (the Silver card opens CliQ for his customers). Every number comes from the server
   (GET /api/wallet, server/commission.ts); in the tour, or for a guest, the page shows his store with nothing in it.

   Motion: the pop-ups grow out of the button that opened them and shrink back into it, the slip prints once, the stamp
   lands; transform and opacity only, plain fades with reduced motion. The card never moves: only its shine follows the
   cursor. */

type Per = "month" | "day";
type Range = { from: string; to: string } | null;
type Tab = "all" | WalletPay | "due";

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
    stamp: t("بانتظار التأكيد", "Awaiting confirmation"),
    when: (hours: number) =>
      t(
        `للطلبات الجديدة: كل عمولة تُدفع خلال ${hoursText(hours, "ar")} من انتهاء فترة الإرجاع لطلبها، أو من التوصيل إن لم تكن لديك فترة إرجاع. ويحتفظ كل طلب بمدة الدفع ومهلة السماح اللتين طُلب بهما.`,
        `For new orders: each commission is due ${hoursText(hours, "en")} after its order's return period ends, or after delivery if you have no return period. Each order keeps the hours to pay and grace days it was placed with.`,
      ),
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
  const c = SETTING_DEFAULTS.commission;
  return {
    store: { name: loadSetup()?.name ?? "", number: "" },
    settings: c,
    payee: SETTING_DEFAULTS.commission_payee,
    level: { delivered: 0, index: 0, cliqOpen: false, kept: false },
    period: { from, to, today, sales: 0, byPay: { cash: 0, cliq: 0, card: 0 }, commissionPaid: 0, cashToCollect: 0, commission: 0 },
    due: { amount: 0, late: 0, pastGrace: 0, payBy: null, held: 0 },
    objection: { on: false, reviewDays: SETTING_DEFAULTS.commission_objection.reviewDays, latest: null },
    notice: null,
    pays: ["cash"],
    rows: [],
    rowsCut: 0,
    now: Date.now(),
  };
}

/** What the platform tour shows: the made-up store's own store orders (demoData.ts), worked out the way the server works
    out a real store's (server/commission.ts) and the way the tour's statement does (reportColumns.ts tourStatement):
    customers' payments and Bastah's commission on each delivered order, due within the hours to pay after delivery and
    paid when they end (the tour's made-up payment, dated on its due moment, so "Commission paid" for a period is the
    statement's "Paid to Bastah" for it); refunded ones owe nothing; cash orders placed in the period and still on their
    way at its end, never one already a sale in it, are money to collect (storeNumbers collectInPeriod, Reports'
    Payments rule). Every sum in whole fils. The tour pays nothing and objects to nothing (those buttons need a
    signed-in store). */
export function tourWallet(from: string, to: string, today: string): WalletData {
  const w = emptyWallet(from, to, today);
  const s = w.settings;
  let orders: NonNullable<ReturnType<typeof cleanOrder>>[];
  try {
    orders = parseList(localStorage.getItem("seen-orders"), cleanOrder).filter((o) => o.channel === 1);
  } catch {
    return w;
  }
  const now = Date.now();
  const dayOf = (t: number) => storeToday(new Date(t));
  const inPeriod = (t: number) => dayOf(t) >= from && dayOf(t) <= to;
  /* the period's end: the end of its last day, or now for one running to today (the statement's asOf) */
  const end = Math.min(now, dayNumberStart((dayNumberOfKey(to) ?? 0) + 1));
  const delivered = orders.filter((o) => o.status === "delivered").length;
  const index = levelOf(delivered, s);
  const rows: WalletRow[] = [];
  const f = { sales: 0, paid: 0, collect: 0, commission: 0, due: 0, cash: 0, cliq: 0, card: 0 };
  let payByNext: number | null = null;
  for (const o of [...orders].sort((a, b) => b.created - a.created)) {
    const pay = o.pay ?? "cash";
    const fee = commissionOf(o.total - (o.delivery ?? 0), s.rateBp);
    const row = { n: o.id, customer: o.customer, pay, amount: o.total, at: o.created };
    let sold = false;
    if (o.status === "delivered") {
      const done = o.doneAt ?? o.created;
      const payBy = done + s.payHours * 3_600_000;
      sold = inPeriod(done);
      if (payBy > now) {
        rows.push({ ...row, fee, state: "due", hoursLeft: Math.max(1, Math.ceil((payBy - now) / 3_600_000)) });
        f.due += toFils(fee);
        payByNext = payByNext === null ? payBy : Math.min(payByNext, payBy);
      } else if (sold) rows.push({ ...row, fee, state: "paid" });
      /* paid on its due moment: in the period that moment falls in (tourStatement's payment day) */
      if (payBy <= now && inPeriod(payBy)) f.paid += toFils(fee);
      if (sold) {
        f.sales += toFils(o.total);
        f[pay] += toFils(o.total);
        f.commission += toFils(fee);
      }
    } else if (o.status === "refunded") {
      if (inPeriod(o.created)) rows.push({ ...row, fee: null, state: "back" });
    } else if (o.status !== "cancelled") rows.push({ ...row, fee, state: "after" });
    /* the tour's orders keep no history: as they are now, before the period's end (orderAt) */
    if (pay === "cash" && collectInPeriod(inPeriod(o.created), sold, orderAt({ ...o, channel: 1 } as unknown as CountedOrder, end))) f.collect += toFils(o.total);
  }
  const period = {
    ...w.period,
    sales: fromFils(f.sales),
    commissionPaid: fromFils(f.paid),
    commission: fromFils(f.commission),
    cashToCollect: fromFils(f.collect),
    byPay: { cash: fromFils(f.cash), cliq: fromFils(f.cliq), card: fromFils(f.card) },
  };
  const due = { ...w.due, amount: fromFils(f.due), payBy: payByNext };
  const cliqOpen = index >= CLIQ_LEVEL;
  const chosen = loadSetup()?.pays ?? ["cash"];
  return {
    ...w,
    /* «اعترض على العمولة» opens the tour's own statement (components/WalletObjection.tsx tourObjection) */
    objection: { ...w.objection, on: true },
    level: { delivered, index, cliqOpen, kept: false },
    period,
    due,
    pays: chosen.filter((p): p is "cash" | "cliq" => p === "cash" || (p === "cliq" && cliqOpen)),
    rows,
    now,
  };
}

/* object: «اعترض على العمولة», opening on the math (start 1) or on his case's stub (start 4) */
type Kind = "card" | "flow" | "pay";
type Modal = { kind: Kind; btn: HTMLElement | null } | null;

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
  const tableRef = useRef<HTMLElement>(null);
  const payBtnRef = useRef<HTMLButtonElement>(null);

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
  const settings = d?.settings ?? SETTING_DEFAULTS.commission;
  const steps = thresholdsOf(settings);
  const delivered = d?.level.delivered ?? 0;
  const next = level < 3 ? steps[level + 1] : null;
  const pct = next ? Math.min(100, (delivered / next) * 100) : 100;
  const leftText = next === null ? t("وصلت إلى أعلى بطاقة", "You're on the highest card") : delivered >= next ? `${t("وصلت إلى ", "You reached ")}${w.level(level + 1).card}` : `${ordersText(next - delivered, lang)}${t(" حتى ", " to ")}${w.level(level + 1).card}`;

  const open = (kind: Kind, btn: HTMLElement | null) => setModal({ kind, btn });
  const waiting = d?.notice?.status === "waiting";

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

  /* the objection page's «الأرقام صحيحة، سأدفع» comes back here as /wallet?pay=1: the pay pop-up opens once the Wallet
     is in, when something is due and no receipt is waiting (else he just lands on his Wallet) */
  const payAsked = useRef(false);
  useEffect(() => {
    if (payAsked.current || !d || typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("pay") !== "1") return;
    payAsked.current = true;
    q.delete("pay");
    history.replaceState(null, "", window.location.pathname + (q.size ? `?${q}` : ""));
    if (d.due.amount > 0 && d.notice?.status !== "waiting" && onServer()) setModal({ kind: "pay", btn: payBtnRef.current });
  }, [d]);

  return (
    <div className="dash min-h-screen bg-page">
      <DashboardBar active="wallet" subtabs={[t("المحفظة", "Wallet")]} activeSub={0} />
      <CardDefs />
      <main data-lang-fade className="wl mx-auto max-w-[1720px] space-y-7 px-5 py-8 md:px-10">
        {/* the head: the page's name and the two round buttons (the card's progress, how the money reaches him) */}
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
              expanded={modal?.kind === "card"}
              onClick={(e) => open("card", e.currentTarget)}
            />
            <button
              type="button"
              className="wl-hb"
              aria-haspopup="dialog"
              aria-expanded={modal?.kind === "flow"}
              aria-label={t("كيف تصلك أموالك؟", "How does your money reach you?")}
              data-tip={t("كيف تصلك أموالك؟", "How does your money reach you?")}
              onClick={(e) => open("flow", e.currentTarget)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                <circle cx="12" cy="12" r="9.5" />
                <path d="M12 7.2v6" />
                <circle cx="12" cy="16.6" r=".5" fill="currentColor" />
              </svg>
            </button>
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
            {/* the store's card beside the period's money and the commission due */}
            <section className="wl-panel wl-hero">
              <div className="wl-hero-top">
                <div className="wl-own">
                  <BastahCard level={fresh === "idle" ? level : Math.max(level, CLIQ_LEVEL)} w={w} store={d.store} expanded={modal?.kind === "card"} onOpen={(btn) => open("card", btn)} />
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
                  <Strip
                    w={w}
                    d={d}
                    lang={lang}
                    waiting={waiting}
                    payBtnRef={payBtnRef}
                    onPay={(btn) => open("pay", btn)}
                    onSeeOrders={() => {
                      setTab("due");
                      tableRef.current?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
                    }}
                  />
                </div>
              </div>
            </section>

            <Methods w={w} d={d} lang={lang} flip={flip} fresh={fresh} />

            <Payments w={w} d={d} lang={lang} tab={tab} setTab={setTab} sectionRef={tableRef} from={p.from} to={p.to} />
          </>
        )}
      </main>

      {modal && d && (
        <ModalHost
          key={modal.kind}
          modal={modal}
          w={w}
          d={d}
          lang={lang}
          close={() => setModal(null)}
          payBtnRef={payBtnRef}
          sent={(at) => setData((x) => (x ? { ...x, notice: { status: "waiting", at } } : x))}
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

/* ---------- the three figures ---------- */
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
            <Icon k="paid" />
          </span>
          <span>{`${t("عمولات مدفوعة ", "Commission paid ")}${when}`}</span>
        </p>
        <Amount w={w} v={d.period.commissionPaid} lang={lang} />
        <p className="wl-fn">
          {/* each order keeps the rate it was placed at: when the period's orders were charged at another, today's rate is
              named as today's and the period's own are listed (R24) */}
          {(d.period.rates ?? []).some((r) => r !== d.settings.rateBp) ? (
            <>
              {t("النسبة اليوم ", "Today's rate ")}
              <span dir="ltr">{rateText(d.settings.rateBp)}%</span>
              {t("، وتحتفظ الطلبات الأقدم بنسبتها (هذه الفترة: ", "; older orders keep theirs (this period: ")}
              <span dir="ltr">{(d.period.rates ?? []).map((r) => `${rateText(r)}%`).join(" · ")}</span>
              {t(")", ")")}
            </>
          ) : (
            <>
              <span dir="ltr">{rateText(d.settings.rateBp)}%</span> {t("من كل طلب مُسلَّم", "of each delivered order")}
            </>
          )}
        </p>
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


/* ---------- the commission due (all time; it never follows the period) ---------- */
/* a magnifier over a receipt (the objection button), two-tone: the lens is the one Lavender-tint shape */
const AuditIcon = () => (
  <TT
    size={18}
    tint="M20 15.5a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0Z"
    d={["M10.5 20.2L9 19.2l-2 1.3-2-1.3V4.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v5", "M8 7.5h5M8 10.5h3.5", "M20 15.5a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0Z", "M19 18l2.5 2.5"]}
  />
);

function Strip({ w, d, lang, waiting, payBtnRef, onPay, onSeeOrders }: {
  w: W; d: WalletData; lang: Lang; waiting: boolean; payBtnRef: React.RefObject<HTMLButtonElement | null>;
  onPay: (btn: HTMLElement) => void; onSeeOrders: () => void;
}) {
  const t = w.t;
  const due = d.due.amount > 0;
  /* «اعترض على العمولة» opens its own page (/wallet/objection: money is serious, so a plain statement, not a pop-up),
     while Diwan has objections on and something is due or was charged in the period. His latest case (open, or answered
     in the last 30 days) turns it into «تابع اعتراضك», to the same page, and an open one shows the amber pill. */
  const latest = d.objection.latest;
  const isOpen = latest?.status === "open";
  const canObject = (onServer() || demoActive()) && d.objection.on && (due || d.period.commission > 0);
  const caseNo = latest ? <span dir="ltr">#{latest.n}</span> : null;
  /* the late part split by its grace period: past it (ended) and still in it, in whole fils */
  const pastGrace = Math.min(d.due.pastGrace ?? 0, d.due.late);
  const inGrace = fromFils(toFils(d.due.late) - toFils(pastGrace));
  const cm = (v: number) => (
    <>
      {w.jod} <span dir="ltr">{money(v)}</span>
    </>
  );
  return (
    <div className="wl-strip">
      <div className="wl-s1">
        <div className="wl-sst">
          <p className="wl-sl">
            <span>{t("عمولة بسطة المستحقة", "Bastah commission due")}</span>
            <span className="wl-badge">{t("غير مدفوعة · منذ البداية", "Unpaid · All time")}</span>
          </p>
          <Amount w={w} v={d.due.amount} lang={lang} />
        </div>
        <i className="wl-svl" aria-hidden />
        <div className="wl-sdl">
          {/* his open objection (its orders' commission is set aside: not in the amount above, and never late until
              Bastah answers): the amber pill, above the pay-by line as in the mock-up */}
          {isOpen && (
            <p className="o">
              <span className="wl-opill">
                {t("اعتراض قيد المراجعة · ", "Objection under review · ")}
                {caseNo}
              </span>
            </p>
          )}
          {due ? (
            <>
              {/* only a deadline still ahead (never a time already past) */}
              {d.due.payBy !== null && d.due.payBy > d.now && (
                <p className="a">
                  {t("ادفع قبل ", "Pay by ")}
                  <bdi>{payByText(d.due.payBy, lang)}</bdi>
                </p>
              )}
              {/* the late part still in its grace period, and the part whose grace period has ended (R24) */}
              {inGrace > 0 && (
                <p className="b">
                  {t("منها ", "Of it, ")}
                  <b>
                    {cm(inGrace)}
                    {t(" متأخرة", " is late")}
                  </b>
                  {t("، في مهلة السماح", ", in the grace period")}
                </p>
              )}
              {pastGrace > 0 && (
                <p className="b">
                  {t("منها ", "Of it, ")}
                  <b>
                    {cm(pastGrace)}
                    {t(" متأخرة", " is late")}
                  </b>
                  {t("، انتهت مهلة السماح", ", the grace period has ended")}
                </p>
              )}
            </>
          ) : (
            <p className="b">{t("لا عمولة مستحقة عليك الآن.", "No commission due right now.")}</p>
          )}
          {/* the last notice he sent was not accepted: Bastah's reason, until he sends a new one */}
          {d.notice?.status === "rejected" && (
            <p className="r" role="status">
              {t("لم نتمكّن من تأكيد دفعتك الأخيرة", "We couldn't confirm your last payment")}
              {d.notice.reason ? (
                <>
                  {t(": ", ": ")}
                  <bdi>{d.notice.reason}</bdi>
                </>
              ) : null}
            </p>
          )}
        </div>
        {(due || canObject || (latest && onServer())) && (
          <div className="wl-acts">
            {latest && onServer() ? (
              <Link href="/wallet/objection" className="wl-objbtn">
                <AuditIcon />
                {t("تابع اعتراضك", "Follow your objection")}
              </Link>
            ) : (
              canObject && (
                <Link href="/wallet/objection" className="wl-objbtn">
                  <AuditIcon />
                  {t("اعترض على العمولة", "Question this commission")}
                </Link>
              )
            )}
            {due &&
              (waiting ? (
                <span className="wl-sact">
                  <span className="wl-stamp sm">{w.stamp}</span>
                </span>
              ) : (
                onServer() && (
                  <button ref={payBtnRef} type="button" className="wl-paybtn" aria-haspopup="dialog" onClick={(e) => onPay(e.currentTarget)}>
                    {t("ادفع العمولة", "Pay commission")}
                  </button>
                )
              ))}
          </div>
        )}
      </div>
      {due && (
        <div className="wl-s2">
          <span className="wl-when">{w.when(d.settings.payHours)}</span>
          {/* where the focus lands once the receipt is sent: the pay button it was on has turned into the stamp */}
          <button id="wl-seeorders" type="button" className="wl-go" onClick={onSeeOrders}>
            {t("اعرض الطلبات", "See the orders")}
            <span className="ar" aria-hidden>
              {lang === "ar" ? "←" : "→"}
            </span>
          </button>
        </div>
      )}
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
function stateWords(w: W, lang: Lang, r: WalletRow): string {
  const t = w.t;
  switch (r.state) {
    case "return":
      return t("في فترة الإرجاع", "In return period");
    case "after":
      return t("بعد التوصيل", "After delivery");
    case "due":
      return `${t("مستحقة · باقٍ ", "Due · ")}${hoursText(r.hoursLeft ?? 1, lang)}${t("", " left")}`;
    case "paid":
      return t("مدفوعة", "Paid");
    case "late":
      /* its grace period over (graceLeft 0): never said to be still in it (R24) */
      return r.graceLeft === 0 ? t("متأخرة · انتهت مهلة السماح", "Late · grace ended") : t("متأخرة · مهلة السماح", "Late · grace period");
    case "back":
      return t("مسترجع", "Refunded");
    case "held":
      return t("معترض عليه", "Disputed");
    case "waived":
      return t("أُلغيت العمولة", "Commission waived");
  }
}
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
function Payments({ w, d, lang, tab, setTab, sectionRef, from, to }: {
  w: W; d: WalletData; lang: Lang; tab: Tab; setTab: (t: Tab) => void; sectionRef: React.RefObject<HTMLElement | null>; from: string; to: string;
}) {
  const t = w.t;
  /* the tabs: everything, and each way to pay his card has opened (CliQ once it is open) */
  const tabs: [Tab, string][] = [["all", t("الكل", "All")], ["cash", w.method("cash").name], ...(d.level.cliqOpen ? ([["cliq", w.method("cliq").name]] as [Tab, string][]) : [])];
  const inPeriod = (r: WalletRow) => {
    const day = storeToday(new Date(r.at));
    return day >= from && day <= to;
  };
  const rows = d.rows.filter((r) => (tab === "due" ? r.state === "due" || r.state === "late" : inPeriod(r) && (tab === "all" || r.pay === tab)));
  const cell = (v: number) => (
    <span className="wl-num">
      {`${w.jod} `}
      <span dir="ltr">{money(v)}</span>

    </span>
  );
  return (
    <section ref={sectionRef} className="wl-panel wl-sec scroll-mt-24" aria-labelledby="wl-pays">
      <div className="wl-sec-head">
        <div>
          <h2 id="wl-pays">{t("الدفعات", "Payments")}</h2>
          <p>{t("كل دفعة مع طلبها وطريقتها، وعمولة بسطة عليها.", "Every payment with its order, its method and Bastah's commission on it.")}</p>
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
              <th className="end">{t("عمولة بسطة", "Bastah commission")}</th>
              <th>{t("حالة العمولة", "Commission status")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((r) => {
                const back = r.state === "back";
                const fee = r.fee ?? commissionOf(r.amount, d.settings.rateBp);
                return (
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
                    <td className={`end${back ? " back" : ""}`}>{cell(r.amount)}</td>
                    {/* due or late and partly paid: what is left of it to pay (what "due now" counts), its whole commission under it */}
                    <td className={`end${r.state === "paid" || back ? " muted" : ""}`}>
                      {back ? (
                        "—"
                      ) : r.left !== undefined && (r.state === "due" || r.state === "late") ? (
                        <>
                          {cell(r.left)}
                          <div className="small">
                            {t("باقٍ من ", "left of ")}
                            {`${w.jod} `}
                            <span dir="ltr">{money(fee)}</span>
                          </div>
                        </>
                      ) : (
                        cell(fee)
                      )}
                    </td>
                    <td>
                      <span
                        className={`wl-pill ${r.state}`}
                        title={r.state === "late" ? (r.graceLeft === 0 ? t("انتهت مهلة السماح", "The grace period has ended") : `${t("باقٍ ", "")}${daysText(r.graceLeft ?? 0, lang)}${t(" من مهلة السماح", " of the grace period left")}`) : undefined}
                      >
                        {stateWords(w, lang, r)}
                      </span>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="none">
                  <EmptyState compact icon="coin" hint={tab === "due" ? t("لا عمولة مستحقة عليك الآن.", "No commission due right now.") : t("لا دفعات بهذه الطريقة بعد.", "No payments with this method yet.")} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {/* the table keeps the period's newest settled orders (server/commission.ts ROWS_MAX); every order still owing is
          always in it, so only older paid ones can be left out, and it says how many */}
      {tab !== "due" && d.rowsCut > 0 && (
        <p className="mt-3 text-xs font-medium text-muted">
          {lang === "ar"
            ? `لا يظهر هنا ${ordersText(d.rowsCut, "ar")} من أوائل هذه الفترة لا عمولة مستحقة عليها. كل طلب عليه عمولة مستحقة ظاهر في الجدول.`
            : `${ordersText(d.rowsCut, "en")} from earlier in this period, with nothing left to pay, ${d.rowsCut === 1 ? "isn't" : "aren't"} shown here. Every order with commission due is in the table.`}
        </p>
      )}
    </section>
  );
}

/* ---------- the pop-ups ---------- */
function ModalHost({ modal, w, d, lang, close, payBtnRef, sent, replayed }: {
  modal: NonNullable<Modal>; w: W; d: WalletData; lang: Lang; close: () => void; payBtnRef: React.RefObject<HTMLButtonElement | null>;
  sent: (at: number) => void; replayed: () => void;
}) {
  const bd = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const busy = useRef(false);
  useEffect(() => {
    if (bd.current && box.current) growIn(bd.current, box.current, modal.btn);
    box.current?.querySelector<HTMLElement>("[data-close]")?.focus({ preventScroll: true });
  }, [modal.btn]);
  /* the pop-up shrinks back into its button (the pay button may have been drawn again meanwhile: its newest); `then`
     replaces the plain close and its focus return (a sent receipt: the pay button is gone by then) */
  const shut = useCallback(
    async (ms?: number, then?: () => void) => {
      if (closing.current || !bd.current || !box.current) return;
      closing.current = true;
      const back = modal.kind === "pay" ? payBtnRef.current ?? modal.btn : modal.btn;
      await shrinkOut(bd.current, box.current, back, ms);
      if (then) return then();
      close();
      back?.focus({ preventScroll: true });
    },
    [close, modal, payBtnRef],
  );
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy.current) {
        e.preventDefault();
        void shut();
      }
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [shut]);
  const t = w.t;
  const titleId = `wl-mt-${modal.kind}`;
  return (
    <div ref={bd} className="wl-modal" onMouseDown={(e) => e.target === bd.current && !busy.current && void shut()}>
      {modal.kind === "pay" ? (
        <div ref={box} className="wl-rcpt" role="dialog" aria-modal="true" aria-labelledby="wl-payf">
          <PayDialog
            w={w}
            d={d}
            lang={lang}
            setBusy={(b) => (busy.current = b)}
            cancel={() => void shut()}
            /* the receipt is sent: the pay button turns into the «بانتظار التأكيد» stamp, and the focus goes to «اعرض
               الطلبات» beside it (as in the mock-up), not to the button that just left, where a keyboard user would lose
               his place */
            done={async (at) => {
              await shut(350, () => {
                close();
                sent(at);
                requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("wl-seeorders")?.focus({ preventScroll: true })));
              });
            }}
          />
        </div>
      ) : (
        <div ref={box} className="wl-mbox" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <div className="wl-mhead">
            <div>
              <p className="wl-lbl">{modal.kind === "card" ? t("بطاقة بسطة", "Bastah Card") : t("المحفظة", "Wallet")}</p>
              <h3 id={titleId}>
                {modal.kind === "card" ? (
                  <>
                    {t("بطاقتك الآن ", "You're on the ")}
                    {w.level(d.level.index).adj}
                    {t("", " card")}
                  </>
                ) : (
                  t("كيف تصلك أموالك", "How your money reaches you")
                )}
              </h3>
            </div>
            <button type="button" className="wl-x" data-close aria-label={t("إغلاق", "Close")} onClick={() => void shut()}>
              <Line d={X_PATH} size={14} />
            </button>
          </div>
          {modal.kind === "card" ? (
            <CardModal
              w={w}
              d={d}
              lang={lang}
              onReplayed={() =>
                void shut(undefined, () => {
                  close();
                  modal.btn?.focus({ preventScroll: true });
                  replayed();
                })
              }
            />
          ) : (
            <FlowModal w={w} d={d} lang={lang} />
          )}
        </div>
      )}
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

function FlowModal({ w, d, lang }: { w: W; d: WalletData; lang: Lang }) {
  const t = w.t;
  const ex = 50;
  const fee = commissionOf(ex, d.settings.rateBp);
  const g = d.settings.graceDays;
  const n = (v: number) => (
    <span className="num">
      {`${w.jod} `}
      <span dir="ltr">{money(v)}</span>

    </span>
  );
  const steps: [IconKey, string, React.ReactNode][] = [
    ["pay", t("العميل يدفع لك", "The customer pays you"), <>{n(ex)} {t("مباشرة إلى حسابك بكليك أو البطاقة أو Apple Pay، أو نقدًا عند التوصيل", "straight to your account by CliQ, card or Apple Pay, or in cash on delivery")}</>],
    ["wait", t("تنتهي فترة الإرجاع", "The return period ends"), t("أو يُسلَّم الطلب إن لم تكن لديك فترة إرجاع. الطلب المسترجع بلا عمولة.", "or the order is delivered, if you have no return period. A returned order owes no commission.")],
    ["dk", t("تدفع لبسطة عمولتها", "You pay Bastah its commission"), <>{n(fee)} {t("خلال ", "within ")}{hoursText(d.settings.payHours, lang)}{t(" من ذلك", " from then")}</>],
  ];
  const rungs: [keyof typeof IC, string][] = [
    ["now", t("تصبح العمولة متأخرة فورًا، دون إنذار", "It's overdue right away, with no further notice")],
    ["bell", t(`نذكّرك، ولديك مهلة ${daysText(g, "ar")}`, `We remind you, and you get ${g} more ${g === 1 ? "day" : "days"}`)],
    ["pause", t("بعدها يتوقف متجرك مؤقتًا، بعد إشعارك", "Then your store is paused, after we tell you")],
    ["court", t("ثم نطالب بالمبلغ أمام المحاكم مع المصاريف", "Then we claim it in court, with the costs")],
  ];
  return (
    <>
      <p className="wl-msub">
        {t(
          "يدفع لك عملاؤك مباشرة، وتدفع أنت لبسطة عمولتها عن كل طلب. مثلًا، طلب بقيمة 50 دينارًا:",
          "Your customers pay you directly, and you pay Bastah its commission on each order. For example, a 50 JOD order:",
        )}
      </p>
      <p className="wl-msub">
        {t(
          "النسبة ومدة الدفع ومهلة السماح هنا هي الحالية، للطلبات الجديدة؛ ويحتفظ كل طلب بما طُلب به.",
          "The rate, hours to pay and grace days here are today's, for new orders; each order keeps the ones it was placed with.",
        )}
      </p>
      <ol className="wl-jflow">
        {steps.map(([k, b, s], i) => (
          <li key={k}>
            <span className="wl-jic">
              {/* «تدفع لبسطة عمولتها»: Bastah's square app icon, not the B alone (owner, 16 Dec 2026) */}
              {k === "dk" ? <img src="/brand/bastah-app-icon-lavender.svg" alt="" width={36} height={36} className="block rounded-[9px]" /> : <Icon k={k} size={36} />}
            </span>
            <span className="wl-jn">{i + 1}</span>
            <b>{b}</b>
            <small>{s}</small>
          </li>
        ))}
      </ol>
      <section className="wl-late" aria-labelledby="wl-late-t">
        <h4 id="wl-late-t">{t("إن تأخّرت في الدفع", "If you pay late")}</h4>
        <ol className="wl-rungs">
          {rungs.map(([k, s], i) => (
            <li key={k} className={`r${i + 1}`}>
              <span className="wl-ric">
                <Icon k={k} size={18} />
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <p className="wl-safe">
          <Icon k="safe" size={16} />
          <span>{t("بياناتك تبقى محفوظة، ويعود متجرك فور الدفع", "Your data stays safe, and your store reopens as soon as you pay")}</span>
        </p>
      </section>
    </>
  );
}

/* ---------- «ادفع العمولة»: Bastah's printer prints the commission slip; the proof goes with «دفعتُ — أرسل الإشعار» ---------- */

function SlipRow({ w, label, value, ltr = false }: { w: W; label: string; value: string; ltr?: boolean }) {
  const t = w.t;
  /* the whole row copies its value; the small copy icon (components/CopyButton.tsx, the owner's pick for tight places)
     turns into a tick, and a failed copy says so instead of pretending */
  const { state, pulse, copy } = useCopyFeedback();
  return (
    <button
      type="button"
      className={`wl-sr${state === "copied" ? " done" : ""}`}
      title={t("انقر للنسخ", "Click to copy")}
      onClick={() => void copy(value)}
    >
      {/* the small copy icon sits beside the label, never over the value (a long IBAN wraps under it freely) */}
      <span className="k">
        {label}
        <span className="wl-cpi" aria-hidden>
          <CopyGlyph state={state} pulse={pulse} size={14} />
        </span>
      </span>
      <span className="v" {...(ltr ? { dir: "ltr" } : {})}>
        <bdi>{value}</bdi>
      </span>
      <CopyStatus state={state} copied={t("تم النسخ", "Copied")} failed={t("تعذّر النسخ", "Couldn't copy")} />
    </button>
  );
}

function PayDialog({ w, d, lang, setBusy, cancel, done }: { w: W; d: WalletData; lang: Lang; setBusy: (b: boolean) => void; cancel: () => void; done: (at: number) => Promise<void> }) {
  const t = w.t;
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const [sending, setSending] = useState(false);
  const [stamped, setStamped] = useState(false);
  const slip = useRef<HTMLDivElement>(null);
  const stamp = useRef<HTMLSpanElement>(null);
  /* where the stamp lands: brought into view inside the pop-up while the dots show */
  const spot = useRef<HTMLDivElement>(null);
  const key = useRef(Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join(""));
  const bank = lang === "ar" ? d.payee.bank.ar : d.payee.bank.en;

  /* the slip prints once, out of the printer's mouth */
  useEffect(() => {
    if (!reduced()) slip.current?.animate([{ transform: "translateY(-100%)" }, { transform: "none" }], { duration: 1500, delay: 380, easing: "cubic-bezier(.33,1,.68,1)", fill: "backwards" });
  }, []);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  /* the stamp lands on the slip: 1.25 → 1 with a slight settle */
  useEffect(() => {
    if (!stamped || !stamp.current) return;
    stamp.current.animate(
      reduced()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { transform: "rotate(-9deg) scale(1.25)", opacity: 0 },
            { transform: "rotate(-9deg) scale(.98)", opacity: 1, offset: 0.72 },
            { transform: "rotate(-9deg) scale(1)", opacity: 1 },
          ],
      { duration: reduced() ? 200 : 350, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" },
    );
  }, [stamped]);

  const take = (f: File | null | undefined) => {
    if (!f) return;
    if (!/^image\//.test(f.type) && f.type !== "application/pdf") return setError(t("أرفق إثبات الدفع أولًا، صورة أو PDF.", "Attach the proof of payment first, an image or a PDF."));
    if (f.size > FILE_MAX) return setError(t("الملف أكبر من 5 ميجابايت. أرفق ملفًا أصغر.", "The file is larger than 5 MB. Attach a smaller one."));
    setError("");
    setFile(f);
    setUrl(/^image\//.test(f.type) ? URL.createObjectURL(f) : "");
  };

  const send = async () => {
    if (sending) return;
    if (!file) return setError(t("أرفق إثبات الدفع أولًا، صورة أو PDF.", "Attach the proof of payment first, an image or a PDF."));
    setSending(true);
    setBusy(true);
    setError("");
    /* as the mock-up: while sending, scroll the slip (and, on a narrow screen, the pop-up) so the stamp's spot is in view */
    const at = spot.current;
    if (at)
      for (const box of [at.closest(".wl-slipw"), at.closest(".wl-rcpt")]) {
        if (!(box instanceof HTMLElement) || box.scrollHeight <= box.clientHeight + 1) continue;
        const r = at.getBoundingClientRect(), e = box.getBoundingClientRect();
        const mid = r.top + r.height / 2 - e.top;
        if (mid < 60 || mid > e.height - 60) box.scrollTo({ top: box.scrollTop + mid - e.height / 2, behavior: reduced() ? "auto" : "smooth" });
      }
    const data = await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, ""));
      r.onerror = () => res("");
      r.readAsDataURL(file);
    });
    /* the dots for about half a second, and for as long as the server takes */
    const [r] = await Promise.all([merchantCall("/api/wallet/notice", "POST", { data, type: file.type, name: file.name, note, key: key.current }), wait(reduced() ? 150 : 500)]);
    if (!r || r.status !== 200) {
      setSending(false);
      setBusy(false);
      const why = r?.data?.result;
      return setError(
        why === "invalid"
          ? t("أرفق إثبات الدفع أولًا، صورة أو PDF.", "Attach the proof of payment first, an image or a PDF.")
          : why === "waiting"
            ? t("أرسلت إشعارًا من قبل، وهو بانتظار التأكيد.", "You already sent a receipt, and it is awaiting confirmation.")
            : why === "nothing-due"
              ? t("لا عمولة مستحقة عليك الآن.", "No commission due right now.")
              : why === "too-many-tries"
                ? t("محاولات كثيرة. انتظر بضع دقائق ثم حاول مجددًا.", "Too many tries. Wait a few minutes and try again.")
                : why === "storage-full"
                  ? t("لا تستطيع بسطة استقبال ملفات جديدة الآن. حاول لاحقًا.", "Bastah can't take new files right now. Try again later.")
                  : t("لم يُرسل الإشعار. تحقّق من الاتصال وحاول مجددًا.", "The receipt wasn't sent. Check your connection and try again."),
      );
    }
    setStamped(true);
    await wait((reduced() ? 200 : 350) + 1200);
    setBusy(false);
    await done(Number(r.data?.notice?.at) || Date.now());
  };

  return (
    <>
      <div className="wl-pst">
        <div className="wl-prn">
          <div className="wl-prn-top">
            <span className="wl-prn-id">
              <BastahLogo variant="mark" tone="on-dark" height={18} hidden />
              {t("عمولة بسطة", "Bastah commission")}
            </span>
            <span className="wl-prn-led" aria-hidden />
          </div>
          <div className="wl-mouth" aria-hidden>
            <i />
          </div>
        </div>
        <div className="wl-slipw">
          <div className="wl-slip" ref={slip}>
            <div className="wl-sh">
              <h3>{t("عمولة بسطة المستحقة", "Bastah commission due")}</h3>
              <div className="val">
                {lang === "ar" ? (
                  <>
                    <small>{w.jod}</small>
                    <b dir="ltr">{money(d.due.amount)}</b>
                  </>
                ) : (
                  <>
                    <b dir="ltr">{money(d.due.amount)}</b>
                    <small>{w.jod}</small>
                  </>
                )}
              </div>
              {d.due.payBy !== null && d.due.payBy > d.now && (
                <small>
                  {t("ادفع قبل ", "Pay by ")}
                  <bdi>{payByText(d.due.payBy, lang)}</bdi>
                </small>
              )}
              <span className="wl-when">{w.when(d.settings.payHours)}</span>
            </div>
            <div className="wl-scols">
              <div className="wl-ssec">
                <b>
                  <img className="wl-sic" src={LOGOS.cliq} alt="CliQ" />
                </b>
                <SlipRow w={w} label={t("الاسم المستعار", "Alias")} value={d.payee.cliqAlias} ltr />
                <SlipRow w={w} label={t("الاسم", "Name")} value={d.payee.cliqName} ltr />
                <SlipRow w={w} label={t("البنك", "Bank")} value={bank} />
              </div>
              <div className="wl-ssec">
                <b>
                  <span className="wl-sic">
                    <Bank />
                  </span>
                  {t("تحويل بنكي", "Bank transfer")}
                </b>
                <SlipRow w={w} label={t("اسم البنك", "Bank name")} value={bank} />
                <SlipRow w={w} label={t("اسم الحساب", "Account name")} value={d.payee.accountName} ltr />
                <SlipRow w={w} label={t("رقم الآيبان (IBAN)", "IBAN")} value={d.payee.iban} ltr />
              </div>
            </div>
            <div className="wl-ssec wl-sone">
              <SlipRow w={w} label={t("اكتب رقم متجرك في ملاحظة التحويل", "Put your store number in the transfer note")} value={`#${d.store.number}`} ltr />
            </div>
            <div ref={spot} className="wl-stampw" aria-hidden>
              {stamped && (
                <span ref={stamp} className="wl-stamp big">
                  {w.stamp}
                </span>
              )}
            </div>
            <div className="wl-zig" aria-hidden>
              <svg viewBox="0 0 100 10" preserveAspectRatio="none" fill="currentColor">
                <polygon points={ZIG_POINTS} />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="wl-form">
        <div className="wl-fhead">
          <div>
            <h3 id="wl-payf">{t("أرسل إثبات الدفع", "Send your proof of payment")}</h3>
            <p>{t("بعد التحويل، أرفق صورة الإيصال لنتأكد منه.", "After you transfer, attach the receipt so we can confirm it.")}</p>
          </div>
          <button type="button" className="wl-x" data-close aria-label={t("إغلاق", "Close")} disabled={sending} onClick={cancel}>
            <Line d={X_PATH} size={14} />
          </button>
        </div>
        <div className="wl-proof">
          {file ? (
            <div className="wl-chip">
              {url ? <img src={url} alt="" /> : <span className="wl-pdf">PDF</span>}
              <span>
                <bdi>{file.name}</bdi>
                <small>{t("إثبات الدفع", "Proof of payment")}</small>
              </span>
              <button type="button" className="wl-hb" aria-label={t("إزالة الملف", "Remove the file")} disabled={sending} onClick={() => (setFile(null), setUrl(""))}>
                <Line d={X_PATH} size={13} />
              </button>
            </div>
          ) : (
            <label
              className={`wl-drop${over ? " over" : ""}${error && !file ? " bad" : ""}`}
              onDragOver={(e) => (e.preventDefault(), setOver(true))}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                take(e.dataTransfer.files?.[0]);
              }}
            >
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => take(e.target.files?.[0])} />
              <Line d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" size={36} width={1.6} />
              <span>
                <b>{t("أرفق إثبات الدفع", "Attach proof of payment")}</b>
                <small>{t("صورة أو PDF، أو اسحبه إلى هنا", "An image or a PDF, or drop it here")}</small>
              </span>
              <span className="wl-browse">{t("تصفّح", "Browse")}</span>
            </label>
          )}
        </div>
        <label className="wl-lbl2" htmlFor="wl-note">
          {t("ملاحظات (اختياري)", "Notes (optional)")}
        </label>
        <textarea id="wl-note" className="wl-ta" rows={3} maxLength={300} dir="auto" value={note} disabled={sending} onChange={(e) => setNote(e.target.value)} />
        {error && (
          <p className="wl-err" role="alert">
            {error}
          </p>
        )}
        <button type="button" className={`wl-send${sending ? " sending" : ""}`} aria-busy={sending} onClick={() => void send()}>
          <span className="lbl">{t("دفعتُ — أرسل الإشعار", "I've paid — send the receipt")}</span>
          <span className="dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        </button>
      </div>
    </>
  );
}
