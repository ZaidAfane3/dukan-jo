"use client";

import "./carts.css";
import { arCount, arManyAt, countNum } from "./arCount";
import "./cartsFrames.css";
import "./cartsList.css";
import Link from "next/link";
import { demoActive } from "./demoSandbox";
import { readTourCarts, type TourCart } from "./demoData";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { brandName, content } from "./content";
import { jordanDaysAgo } from "./jordanTime";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { cleanOrder, parseList } from "./records";
import { initialOf } from "./safe";
import { usePageTitle } from "./pageTitle";
import { merchantCall, onServer } from "./merchantApi";
import { usePublicSettings } from "./platformPublic";
import { CART_REMINDER_DEFAULTS } from "./diwan/platformSettings";
import { PIC_SIZES, pictureProps } from "./picture";
import { maskEmail } from "./safeEmail";
import { merchantMoney } from "./moneyText";
import { cartRangeStart, wholePercent } from "./storeNumbers";
import { EmptyState } from "./dash/EmptyState";
import { ArtLeft, ArtReminded, ArtReturned, Arrow, Cog, Tick } from "./cartsFramesArt";
import { InfoNote, marketingNotes } from "./dash/InfoNote";

/* Marketing > Abandoned carts, as the owner's mock-up of 8 Dec 2026 draws it (redesign/wip/carts-redesign.js), with the
   owner's top card of 16 Dec 2026 ("three frames", components/cartsFrames.css): the money waiting in carts on a Dark side,
   and the road a cart takes (left → reminded → came back) as three framed pictures with their counts; then the owner's
   list of carts of 18 Dec 2026 (components/cartsList.css): a filter by stage, and one row per cart with its customer,
   products, amount, age and its three steps. Reminders are automatic only (owner,
   16 Dec 2026: no button that reminds one cart or all of them): the merchant sets them up on Automatic reminders
   (components/CartAutoReminders.tsx) and the server sends each when it is due (server/storeCarts.ts). The carts are the
   store's real ones (GET /api/abandoned-carts); the platform tour shows the mock-up's sample carts instead. */

/* A cart customers left on the merchant's live store (server/storeCarts.ts CartRow), or one of the tour's samples */
type AutoState = "next" | "soon" | "full" | "closed" | "done" | "phone" | "off" | "before" | "missed" | "recovered";
type Cart = {
  id: string;
  /* the name the customer typed, or "" */
  name: string;
  /* his email, else his mobile */
  contact: string;
  channel: "email" | "phone";
  items: number;
  products: string[];
  lines: { name: string; qty: number; image: string }[];
  city: string;
  total: number;
  createdAt: string;
  updatedAt: string;
  reminders: number;
  remindedAt: string | null;
  /* its automatic reminders: what comes next, and when ("next") */
  auto: { state: AutoState; at: string | null };
  recovered: boolean;
  order: number | null;
};

type Stats = { count: number; open: number; openValue: number; recoveredCarts: number; reminded: number; notReminded: number };
const NO_STATS: Stats = { count: 0, open: 0, openValue: 0, recoveredCarts: 0, reminded: 0, notReminded: 0 };
/* a cart's stage on its road, as the top card's three frames count them (the list's row class): left and never reminded,
   reminded and still open, or ended by an order (whether or not a reminder reached it first) */
type Stage = "is-left" | "is-reminded" | "is-returned";
const STAGES: Stage[] = ["is-left", "is-reminded", "is-returned"];
type Filter = "all" | Stage;
const stageOf = (c: Cart): Stage => (c.recovered ? "is-returned" : c.reminders > 0 ? "is-reminded" : "is-left");
/* which counted form a number takes, as Arabic counts (components/notifications.ts remindAllText): 1, 2, 3 to 10, and
   11 and up (by the last two digits: 103 is "few"). English uses "one" for 1 and the same words for the rest */
type Form = "one" | "two" | "few" | "many";

/* the page's words, the mock-up's own in both languages */
const words = {
  en: {
    eyebrow: "Marketing",
    title: ["Carts waiting for ", "their owners"],
    /* the «?» beside the title: every limit on carts and reminders. The reminders' numbers are Diwan's (platform setting
       cart_reminders: {max}, {gap} hours, {store} a store, {address} an address), the rest server/storeCarts.ts's
       (CART_IDLE_MINUTES, CART_KEEP_DAYS) */
    limitsOpen: "Limits on carts and reminders",
    limits: [
      "A cart shows here once the customer has typed an email or mobile at checkout and left it for an hour.",
      "Reminders go by themselves, at the times you pick in Automatic reminders, and only to carts left after you turned them on.",
      "A cart gets at most {max}, at least {gap} apart.",
      "Your store sends up to {store} a day.",
      "The same email gets at most {address} a day, from all stores together.",
      "Reminders go by email only: WhatsApp is coming soon.",
      "A cart left untouched for 30 days is deleted.",
    ],
    /* the numbers in those lines, in their counted form */
    nReminders: { one: "1 reminder", two: "{n} reminders", few: "{n} reminders", many: "{n} reminders" },
    nHours: { one: "1 hour", two: "{n} hours", few: "{n} hours", many: "{n} hours" },
    sub: "Customers who added products and didn't finish. A reminder at the right time brings many of them back.",
    period: "Period",
    waiting: "Sales waiting in carts",
    /* the counts take their counted form (counted(): one, two, few, many); {k} in leftSome is leftK's form of the carts
       never reminded */
    leftSome: {
      one: "1 cart your customers left, and it never got a reminder.",
      two: "{n} carts your customers left, {k} never got a reminder.",
      few: "{n} carts your customers left, {k} never got a reminder.",
      many: "{n} carts your customers left, {k} never got a reminder.",
    },
    leftK: { one: "{n}", two: "{n}", few: "{n}", many: "{n}" },
    leftAll: {
      one: "1 cart your customers left, and it got a reminder.",
      two: "{n} carts your customers left, and both got a reminder.",
      few: "{n} carts your customers left, and every one got a reminder.",
      many: "{n} carts your customers left, and every one got a reminder.",
    },
    leftNone: "No carts left in this period.",
    allDone: "Every cart got a reminder",
    /* the status under the amount while some carts have had no reminder yet: whether the automatic ones are going */
    autoOn: "Automatic reminders are on",
    autoOff: "Automatic reminders are off",
    /* on, but held back as the server's sweep holds them: the store is closed (paused, not opened yet, suspended), or it
       sent its most reminders for these 24 hours */
    autoPlan: "Automatic reminders are paused: they aren't in your plan",
    autoOrders: "Automatic reminders wait: new orders in your store are paused",
    autoClosed: "Automatic reminders wait: your store is closed",
    autoFull: "Your store sent its most reminders for today: the rest go later",
    auto: "Automatic reminders",
    road: "A cart's road",
    steps: [
      ["Left", "Products added, order not finished"],
      ["Reminded", "An email in your store's name"],
      ["Came back", "The customer finished the order"],
    ],
    /* the list's filter: «الكل», then the three stages (steps' names above); its name for screen readers */
    all: "All",
    stages: "Carts by stage",
    empty: "No abandoned carts",
    emptyHint: "Carts customers leave before finishing an order show up here.",
    /* the real carts' own states (not in the mock-up's sample) */
    loadFail: "The carts couldn't load. Check your connection and try again.",
    retry: "Try again",
    more: "Show more",
    moreLoading: "Loading…",
    moreFail: "More carts couldn't load. Check your connection and try again.",
    /* counted by {m}, the period's carts */
    /* the filter's numbers count every cart of the period; its rows, the ones shown */
    showing: {
      one: "Showing {n} of 1 cart. The filter shows the carts loaded so far.",
      two: "Showing {n} of {m} carts. The filter shows the carts loaded so far.",
      few: "Showing {n} of {m} carts. The filter shows the carts loaded so far.",
      many: "Showing {n} of {m} carts. The filter shows the carts loaded so far.",
    },
  },
  ar: {
    eyebrow: "التسويق",
    title: ["سلات تنتظر ", "عودة أصحابها"],
    limitsOpen: "حدود السلات والتذكيرات",
    limits: [
      "تظهر السلة هنا بعد أن يكتب العميل بريده أو رقم جواله عند الدفع ويتركها ساعة.",
      "تُرسل التذكيرات وحدها في المواعيد التي تختارها في «التذكيرات التلقائية»، وفقط للسلات التي تُركت بعد تشغيلها.",
      "تحصل السلة على {max} كحد أقصى، بين كل تذكيرين {gap} على الأقل.",
      "يرسل متجرك حتى {store} في اليوم.",
      "يصل البريد نفسه {address} في اليوم كحد أقصى، من كل المتاجر معًا.",
      "التذكير بالبريد الإلكتروني فقط: التذكير عبر واتساب قريبًا.",
      "السلة التي لا تتغير 30 يومًا تُحذف.",
    ],
    nReminders: { one: "تذكير واحد", two: "تذكيران", few: "{n} تذكيرات", many: "{n} تذكيرًا" },
    nHours: { one: "ساعة", two: "ساعتان", few: "{n} ساعات", many: "{n} ساعة" },
    sub: "عملاء أضافوا منتجات ولم يكملوا الطلب. تذكير في الوقت المناسب يعيد كثيرًا منهم.",
    period: "الفترة",
    waiting: "مبيعات تنتظر في السلات",
    leftSome: {
      one: "سلة واحدة تركها عملاؤك، ولم يصلها أي تذكير.",
      two: "سلتان تركهما عملاؤك، {k} منهما لم يصلها أي تذكير.",
      few: "{n} سلات تركها عملاؤك، {k} منها لم يصلها أي تذكير.",
      many: "{n} سلة تركها عملاؤك، {k} منها لم يصلها أي تذكير.",
    },
    leftK: { one: "واحدة", two: "اثنتان", few: "{n}", many: "{n}" },
    leftAll: {
      one: "سلة واحدة تركها عملاؤك، ووصلها تذكير.",
      two: "سلتان تركهما عملاؤك، وكلتاهما وصلها تذكير.",
      few: "{n} سلات تركها عملاؤك، وكلها وصلها تذكير.",
      many: "{n} سلة تركها عملاؤك، وكلها وصلها تذكير.",
    },
    leftNone: "لا سلات متروكة في هذه الفترة.",
    allDone: "كل السلات وصلها تذكير",
    autoOn: "التذكيرات التلقائية تعمل",
    autoOff: "التذكيرات التلقائية متوقفة",
    autoPlan: "التذكيرات التلقائية متوقفة: ليست ضمن باقتك",
    autoOrders: "التذكيرات التلقائية تنتظر: الطلبات الجديدة في متجرك متوقفة مؤقتًا",
    autoClosed: "التذكيرات التلقائية تنتظر: متجرك مغلق",
    autoFull: "أرسل متجرك أقصى عدد من التذكيرات لليوم: البقية تُرسل لاحقًا",
    auto: "التذكيرات التلقائية",
    road: "طريق السلة",
    steps: [
      ["تُركت", "أضاف العميل منتجات ولم يُكمل الطلب"],
      ["وصلها تذكير", "بريد إلكتروني باسم متجرك"],
      ["عادت واشترت", "أكمل العميل طلبه"],
    ],
    all: "الكل",
    stages: "السلات حسب المرحلة",
    empty: "لا توجد سلات متروكة",
    emptyHint: "ستظهر هنا السلات التي يتركها العملاء قبل إكمال الطلب.",
    loadFail: "تعذّر تحميل السلات. تحقّق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
    more: "عرض المزيد",
    moreLoading: "جارٍ التحميل…",
    moreFail: "تعذّر تحميل المزيد من السلات. تحقّق من اتصالك وحاول مجددًا.",
    showing: {
      one: "يظهر {n} من سلة واحدة. التصفية تشمل السلات المحمّلة حتى الآن.",
      two: "يظهر {n} من سلتين. التصفية تشمل السلات المحمّلة حتى الآن.",
      few: "يظهر {n} من {m} سلات. التصفية تشمل السلات المحمّلة حتى الآن.",
      many: "يظهر {n} من {m} سلة. التصفية تشمل السلات المحمّلة حتى الآن.",
    },
  },
};

/* ---------- the tour's sample carts (the mock-up's own: who, where, how many hours ago, which products) ---------- */
const SAMPLE_PRODUCTS: [ar: string, en: string, price: number][] = [
  ["عود ملكي 50 مل", "Royal oud 50 ml", 38],
  ["عطر الورد الطائفي", "Taifi rose", 45],
  ["صندوق هدايا", "Gift box", 55],
  ["بخور كمبودي", "Cambodian incense", 22],
  ["مبخرة نحاسية", "Brass burner", 27],
  ["مسك الطهارة", "White musk", 9.5],
];
/* (`back`: the customer came back and ordered, so the list's three stages all have carts: a quarter of the last 30 days') */
const SAMPLE_CARTS: { c: [string, string]; h: number; p: [number, number][]; sent: number; back?: true }[] = [
  { c: ["عمّان", "Amman"], h: 2, p: [[0, 1], [5, 1]], sent: 0 },
  { c: ["إربد", "Irbid"], h: 9, p: [[1, 2]], sent: 0 },
  { c: ["الزرقاء", "Zarqa"], h: 30, p: [[2, 1], [3, 1], [5, 2]], sent: 1, back: true },
  { c: ["السلط", "Salt"], h: 52, p: [[4, 1]], sent: 1 },
  { c: ["عمّان", "Amman"], h: 96, p: [[0, 1], [1, 1]], sent: 2 },
  { c: ["مادبا", "Madaba"], h: 150, p: [[3, 2], [5, 1]], sent: 0 },
  { c: ["العقبة", "Aqaba"], h: 260, p: [[5, 1]], sent: 0 },
  { c: ["عمّان", "Amman"], h: 410, p: [[2, 1], [4, 1]], sent: 1, back: true },
];
/* the days each period reaches back, for the samples (the real carts are picked by the server) */

/* ---------- icons ---------- */
const P = {
  cart: "M2 3H3.2192C3.6781 3 4.0781 3.3123 4.1894 3.7575L5 7M5 7H20.9978C21.7204 7 22.2044 7.74289 21.9126 8.40393L19.2632 14.4039C19.1032 14.7662 18.7445 15 18.3484 15H7.78078C7.32191 15 6.92193 14.6877 6.81063 14.2425L5 7Z",
  cartBody: "M5 7H20.9978C21.7204 7 22.2044 7.74289 21.9126 8.40393L19.2632 14.4039C19.1032 14.7662 18.7445 15 18.3484 15H7.78078C7.32191 15 6.92193 14.6877 6.81063 14.2425L5 7Z",
  wheels: "M10.5 20.5C10.5 21.3284 9.8284 22 9 22C8.1716 22 7.5 21.3284 7.5 20.5C7.5 19.6716 8.1716 19 9 19C9.8284 19 10.5 19.6716 10.5 20.5ZM18.5 20.5C18.5 21.3284 17.8284 22 17 22C16.1716 22 15.5 21.3284 15.5 20.5C15.5 19.6716 16.1716 19 17 19C17.8284 19 18.5 19.6716 18.5 20.5Z",
};

/* the list's icons, the owner's (Bastah-carts-list-prompt.md): the three steps (a cart, an envelope, a tick), and the
   person in the circle of a customer with no name */
const StepCart = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="8" cy="21" r="1" />
    <circle cx="19" cy="21" r="1" />
    <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
  </svg>
);
const StepMail = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
);
const StepTick = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
const Person = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);

/* how a cart's customer can be reached, as the list shows it: an email never whole (owner, 18 Dec 2026). The server
   already sends it masked (server/storeCarts.ts); masked again here with the same rule (components/safeEmail.ts), which
   leaves a masked one as it is. A mobile number stays as it is. */
const contactOf = (c: Cart) => (c.contact.includes("@") ? maskEmail(c.contact) : c.contact);
/** A two-tone icon (the icon rule: the line in the text's colour, one Lavender tint shape `tint` under it) */
function TT({ d, tint, size = 20, fill }: { d: string; tint: string; size?: number; fill?: string }) {
  return (
    <svg className="cz-tt" viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false">
      <path className="tn" d={tint} />
      <g className="ln" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </g>
      {fill && <path d={fill} fill="currentColor" stroke="none" />}
    </svg>
  );
}

/** An amount as the merchant's pages write it (moneyText.ts merchantMoney): at least two decimals, all three when it has
    fils ("14.475", never "14.48", as the Abandoned carts file writes it), thousands with commas, Latin digits */
export const money = (n: number) => merchantMoney(Number(n) || 0);
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => { const x = v[k] ?? ""; return typeof x === "number" ? countNum(x) : x; });
const formOf = (n: number): Form => {
  const rest = n % 100;
  return n === 1 ? "one" : n === 2 ? "two" : rest >= 3 && rest <= 10 ? "few" : "many";
};
/** A count in its counted form (the page's words), {n} filled with it, and any other {name} from `v` */
const counted = (w: Record<Form, string>, n: number, v: Record<string, string | number> = {}) => fill(w[formOf(n)], { n, ...v });
const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* «?» beside the title: opens the list of limits under it; Esc or a press outside closes it */
function LimitsHelp({ label, lines }: { label: string; lines: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btn.current?.focus();
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <span ref={box} className="cz-help">
      <button ref={btn} type="button" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        ?
      </button>
      {open && (
        <span role="dialog" aria-label={label} className="cz-helpbox">
          <b>{label}</b>
          <ul>
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </span>
      )}
    </span>
  );
}

/* The owner's top card (16 Dec 2026, components/cartsFrames.css): the money on the Dark side, and the road a cart takes as
   three framed pictures (the stall with baskets, the reminder reaching the house, the customer back at the stall), each
   with its count. The root's classes say what the frames show (has-left, has-reminded, has-returned; is-zero on a frame
   whose count is 0). The entrance (is-waiting, then is-playing for 4.9 s) plays the first time the card is on screen and
   again each time `replay` changes (a new period's numbers are in); with less motion asked for, nothing moves. The
   owner's script did it with classList; here the same classes are React state, so a render never wipes them. */
function HeroFrames({ lang, cur, top, rate, line, status, statusOn, autoLabel, replay }: {
  lang: "ar" | "en";
  cur: string;
  top: Stats;
  rate: number;
  /* the line under the amount (the carts left and how many never got a reminder), when there are carts */
  line: string;
  status: string;
  /* the status is good news (green with a tick): every cart reminded, or reminders going */
  statusOn: boolean;
  autoLabel: string;
  replay: number;
}) {
  const t = words[lang];
  const ref = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState<"" | "is-waiting" | "is-playing">("");
  const [go, setGo] = useState(0);
  const pending = useRef(false);
  const timer = useRef(0);
  const play = useCallback(() => {
    if (calm()) return;
    pending.current = true;
    setPhase("is-waiting");
    setGo((n) => n + 1);
  }, []);
  /* afPlay: from waiting (nothing shown) to playing, with a layout read between, so the animations start again */
  useLayoutEffect(() => {
    if (!pending.current || phase !== "is-waiting") return;
    pending.current = false;
    void ref.current?.getBoundingClientRect();
    setPhase("is-playing");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPhase(""), 2500);
  }, [phase, go]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  /* afWatch: hidden until the card is 40% on screen the first time, then played once */
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || !("IntersectionObserver" in window) || calm()) return;
    setPhase("is-waiting");
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        play();
      },
      { threshold: 0.4 },
    );
    io.observe(root);
    return () => io.disconnect();
  }, [play]);
  /* a new period's numbers: played again */
  const firstReplay = useRef(replay);
  useEffect(() => {
    if (replay === firstReplay.current) return;
    play();
  }, [replay, play]);

  const n = [top.count, top.reminded, top.recoveredCarts];
  const ar = lang === "ar";
  const cls = ["af", n[0] > 0 && "has-left", n[1] > 0 && "has-reminded", n[2] > 0 && "has-returned", phase].filter(Boolean).join(" ");
  const arts = [<ArtLeft key="l" />, <ArtReminded key="r" />, <ArtReturned key="b" />];
  return (
    <section ref={ref} className={cls} dir={ar ? "rtl" : "ltr"} lang={lang} aria-label={t.road}>
      <div className="af-side">
        <p className="af-label">{t.waiting}</p>
        {/* the amount and its currency, kept left to right (Arabic: «د.أ 386.50» at the line's start; English: "386.50 JOD") */}
        <p className="af-amount" dir="ltr">
          {ar ? (
            <>
              <span>{cur}</span>
              <b>{money(top.openValue)}</b>
            </>
          ) : (
            <>
              <b>{money(top.openValue)}</b>
              <span>{cur}</span>
            </>
          )}
        </p>
        <p className="af-none">{t.leftNone}</p>
        {n[0] > 0 && line && <p className="af-line">{line}</p>}
        <p className={`af-status${statusOn ? "" : " af-status-off"}`}>
          {statusOn && <Tick />}
          {status}
        </p>
        <Link className="af-btn" href="/marketing/reminders">
          <Cog />
          {autoLabel}
        </Link>
      </div>
      <ol className="af-frames">
        {(["left", "reminded", "returned"] as const).map((k, i) => (
          <li key={k} className={`af-frame af-frame-${k}${n[i] === 0 ? " is-zero" : ""}`} style={{ "--af-k": i } as CSSProperties}>
            {i > 0 && <Arrow />}
            <div className="af-pic">{arts[i]}</div>
            <div className="af-stat">
              <span className="af-n">{n[i]}</span>
              <div>
                <strong>
                  {t.steps[i][0]}
                  {i === 2 && <em dir="ltr">{rate}%</em>}
                </strong>
                <span>{t.steps[i][1]}</span>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* The owner's list of carts (18 Dec 2026, components/cartsList.css): «الكل» and the three stages with their numbers (the
   period's, from the same sums as the top card), then one row per cart shown: the circle with the customer's first
   letter, the name and the contact (an email never whole), up to three product pictures and the number of products, the
   amount, how long ago, and the three steps with the stage's name. The entrance (is-waiting, then is-playing for 1.6 s)
   plays the first time the list is on screen and again each time the filter changes; with less motion asked for,
   nothing moves. The owner's clPlay/clWatch did it with classList; here the same classes are React state. No reminder
   button and no arrow: reminders are automatic only (owner, 16 Dec 2026), and a cart has no page of its own. */
function CartsList({ lang, carts, counts, cur, ago, pieces, hoursOf, footer }: {
  lang: "ar" | "en";
  /* the carts loaded so far (the first page, and any "Show more" added) */
  carts: Cart[];
  /* the period's carts at each stage, and all of them */
  counts: Record<Filter, number>;
  cur: string;
  ago: (hours: number) => string;
  pieces: (n: number) => string;
  hoursOf: (c: Cart) => number;
  /* under the list: "Show more" */
  footer?: ReactNode;
}) {
  const t = words[lang];
  const ar = lang === "ar";
  const [filter, setFilter] = useState<Filter>("all");
  const ref = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState<"" | "is-waiting" | "is-playing">("");
  const [go, setGo] = useState(0);
  const pending = useRef(false);
  const timer = useRef(0);
  /* clPlay */
  const play = useCallback(() => {
    if (calm()) return;
    pending.current = true;
    setPhase("is-waiting");
    setGo((n) => n + 1);
  }, []);
  /* from waiting to playing, with a layout read between, so the transitions start again */
  useLayoutEffect(() => {
    if (!pending.current || phase !== "is-waiting") return;
    pending.current = false;
    void ref.current?.getBoundingClientRect();
    setPhase("is-playing");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPhase(""), 1600);
  }, [phase, go]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  /* clWatch: hidden until the list is 10% on screen the first time, then played once */
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || calm()) return;
    if (!("IntersectionObserver" in window)) {
      play();
      return;
    }
    setPhase("is-waiting");
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        play();
      },
      { threshold: 0.1 },
    );
    io.observe(root);
    return () => io.disconnect();
  }, [play]);

  const shown = filter === "all" ? carts : carts.filter((c) => stageOf(c) === filter);
  const name = (f: Filter) => (f === "all" ? t.all : t.steps[STAGES.indexOf(f)][0]);
  return (
    <section ref={ref} className={`cl${phase ? ` ${phase}` : ""}`} dir={ar ? "rtl" : "ltr"} lang={lang}>
      <div className="cl-tabs" role="tablist" aria-label={t.stages}>
        {(["all", ...STAGES] as Filter[]).map((f) => (
          <button
            key={f}
            className={`cl-tab${filter === f ? " is-on" : ""}`}
            type="button"
            role="tab"
            aria-selected={filter === f}
            data-cl-filter={f}
            onClick={() => {
              setFilter(f);
              play();
            }}
          >
            {name(f)}
            <span className="cl-tab-count">{counts[f]}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        /* a stage with no cart loaded: the page's own empty box */
        <EmptyState icon={<TT d={P.cart} tint={P.cartBody} fill={P.wheels} size={48} />} title={t.empty} hint={t.emptyHint} />
      ) : (
        <ul className="cl-list">
          {shown.map((c, i) => {
            const stage = stageOf(c);
            const contact = contactOf(c);
            /* the products' own pictures, three at most (none: the number alone) */
            const pics = c.lines.map((x) => x.image.trim()).filter(Boolean).slice(0, 3);
            return (
              <li key={c.id} className={`cl-row ${stage}`} style={{ "--i": Math.min(i, 10) } as CSSProperties}>
                <span className="cl-avatar" aria-hidden="true">{c.name ? initialOf(c.name) : <Person />}</span>
                <div className="cl-who">
                  {/* the name (typed by the customer, maybe in the other language) and the contact are isolated, so they
                      never swap places with the page's words; with no name, the contact is the main line */}
                  {c.name ? (
                    <>
                      <span className="cl-name"><bdi>{c.name}</bdi></span>
                      {contact && <span className="cl-contact" dir="ltr">{contact}</span>}
                    </>
                  ) : (
                    <span className="cl-name"><bdi dir="ltr">{contact}</bdi></span>
                  )}
                </div>
                <div className="cl-items">
                  {pics.length > 0 && (
                    <span className="cl-thumbs">
                      {pics.map((src, k) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={k} className="cl-thumb" alt="" {...pictureProps(src, PIC_SIZES.small)} loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                      ))}
                    </span>
                  )}
                  <span className="cl-count">{pieces(c.items)}</span>
                </div>
                <span className="cl-amount" dir="ltr">
                  <b>{money(c.total)}</b> {cur}
                </span>
                <span className="cl-time">{ago(hoursOf(c))}</span>
                <div className="cl-journey">
                  <span className="cl-steps">
                    <i className="cl-step cl-step-1"><StepCart /></i>
                    <i className="cl-link cl-link-1" />
                    <i className="cl-step cl-step-2"><StepMail /></i>
                    <i className="cl-link cl-link-2" />
                    <i className="cl-step cl-step-3"><StepTick /></i>
                  </span>
                  <span className="cl-status">{t.steps[STAGES.indexOf(stage)][0]}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {footer}
    </section>
  );
}

export function AbandonedCarts() {
  const { lang } = usePrefs();
  const m = content[lang].marketing;
  const r = content[lang].reports;
  const t = words[lang];
  const ar = lang === "ar";
  const cur = ar ? "د.أ" : "JOD";
  /* Diwan's switch and limits for reminders (an older copy without the limits: the starting ones) */
  const rem = { ...CART_REMINDER_DEFAULTS, ...usePublicSettings().cart_reminders };

  /* In the platform tour the carts are the mock-up's samples */
  const [tour, setTour] = useState(false);
  const [tourNames, setTourNames] = useState<string[]>([]);
  /* the tour's carts, of its own products and customers (demoData.ts); none in an older tour copy: the samples below */
  const [tourCarts, setTourCarts] = useState<TourCart[]>([]);
  /* the mock-up starts on the last 30 days */
  const [range, setRange] = useState(1);
  /* a signed-in merchant's store (not the tour): its real carts, from Bastah's server (null: not read yet, or failed) */
  const [live, setLive] = useState(false);
  const [carts, setCarts] = useState<Cart[] | null>(null);
  const [stats, setStats] = useState<Stats>(NO_STATS);
  /* whether the store's automatic reminders are on (its switch and Diwan's), and while on, whether they wait: the store
     is closed, its new orders are paused by his plan, or it sent its most for today */
  const [autoOn, setAutoOn] = useState(false);
  /* he turned them on, but his plan has none: they are paused, and the page says why */
  const [autoPlan, setAutoPlan] = useState(false);
  const [autoHeld, setAutoHeld] = useState<"closed" | "paused" | "full" | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  /* where the next page of carts starts (null: all are shown), and its loading */
  const [next, setNext] = useState<string | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const reading = useRef(0);
  /* the top card plays its entrance again once another period's numbers are in */
  const [replay, setReplay] = useState(0);
  const shownRange = useRef<number | null>(null);
  /* the clock the ages are read against: set when the carts arrive (and each minute), so a render never reads it */
  const [now, setNow] = useState(0);

  usePageTitle(`${brandName(lang)} | ${m.menu[0]}`);

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    if (demoActive()) {
      setTour(true);
      setTourCarts(readTourCarts());
      try {
        const orders = parseList(localStorage.getItem("seen-orders"), cleanOrder);
        setTourNames(orders.map((o) => o.customer).slice(0, 9));
      } catch {
        /* the sample names stay */
      }
    } else setLive(onServer());
    return () => window.clearInterval(id);
  }, []);

  const statsOf = (d: Record<string, unknown>): Stats => ({
    count: Number(d.count) || 0,
    open: Number(d.open) || 0,
    openValue: Number(d.openValue) || 0,
    recoveredCarts: Number(d.recoveredCarts) || 0,
    reminded: Number(d.reminded) || 0,
    notReminded: Number(d.notReminded) || 0,
  });
  const shown = (rg: number) => {
    if (shownRange.current !== null && shownRange.current !== rg) setReplay((x) => x + 1);
    shownRange.current = rg;
  };

  /* the store's real carts for the period picked */
  const read = useCallback(async (rg: number) => {
    const n = ++reading.current;
    setLoading(true);
    setFailed(false);
    setMoreFailed(false);
    setMoreLoading(false);
    const res = await merchantCall(`/api/abandoned-carts?range=${rg}`, "GET");
    if (n !== reading.current) return;
    setLoading(false);
    setNow(Date.now());
    if (res?.status === 200 && res.data.result === "ok" && Array.isArray(res.data.carts)) {
      setCarts(res.data.carts as Cart[]);
      setNext(typeof res.data.next === "string" ? res.data.next : null);
      setStats(statsOf(res.data));
      setAutoOn(res.data.auto?.on === true);
      setAutoPlan(res.data.auto?.plan === true);
      setAutoHeld(res.data.auto?.paused === true ? "paused" : res.data.auto?.closed === true ? "closed" : res.data.auto?.full === true ? "full" : null);
      shown(rg);
    } else {
      /* nothing of the period shown before stays: its sums and reminder state would show under the new period's pill */
      setCarts(null);
      setNext(null);
      setStats(NO_STATS);
      setAutoOn(false);
      setAutoHeld(null);
      setFailed(true);
    }
  }, []);
  /* the next page of carts, added under the ones shown (a cart already shown is not added twice) */
  const loadMore = async () => {
    if (!next || moreLoading) return;
    const n = reading.current;
    setMoreLoading(true);
    setMoreFailed(false);
    const res = await merchantCall(`/api/abandoned-carts?range=${range}&before=${encodeURIComponent(next)}`, "GET");
    if (n !== reading.current) return;
    setMoreLoading(false);
    if (res?.status === 200 && res.data.result === "ok" && Array.isArray(res.data.carts)) {
      setCarts((all) => {
        const seen = new Set((all ?? []).map((x) => x.id));
        return [...(all ?? []), ...(res.data.carts as Cart[]).filter((x) => !seen.has(x.id))];
      });
      setNext(typeof res.data.next === "string" ? res.data.next : null);
      setStats(statsOf(res.data));
    } else setMoreFailed(true);
  };
  useEffect(() => {
    if (live) void read(range);
  }, [live, range, read]);
  /* the tour's samples change with the period at once */
  useEffect(() => {
    if (tour) shown(range);
  }, [tour, range]);

  /* the tour's sample carts for the period picked, their reminders acted out as automatic ones */
  const samples: Cart[] = useMemo(() => {
    if (!tour || !now) return [];
    const since = cartRangeStart(range, now);
    if (tourCarts.length) {
      return tourCarts
        .filter((b) => b.at >= since)
        .map((b) => {
          const at = new Date(b.at).toISOString();
          const h = (now - b.at) / 3_600_000;
          const auto: Cart["auto"] = b.back ? { state: "recovered", at: null } : b.sent >= 2 ? { state: "done", at: null } : { state: "next", at: new Date(now + (b.sent ? Math.max(1, 24 - (h % 24)) : Math.max(1, 3 - h)) * 3_600_000).toISOString() };
          return {
            id: b.id, name: b.name, contact: "", channel: "email" as const,
            items: b.lines.reduce((a, x) => a + x.qty, 0), products: b.lines.map((x) => x.name), lines: b.lines.map((x) => ({ name: x.name, qty: x.qty, image: x.image })), city: b.city,
            total: b.total, createdAt: at, updatedAt: at, reminders: b.sent, remindedAt: null, auto, recovered: b.back, order: null,
          };
        });
    }
    const names = tourNames.length ? m.names.map((n, i) => tourNames[i] ?? n) : m.names;
    return SAMPLE_CARTS.map((b, i) => {
      const lines = b.p.map(([k, q]) => ({ name: SAMPLE_PRODUCTS[k][ar ? 0 : 1], qty: q, image: "" }));
      const at = new Date(now - b.h * 3_600_000).toISOString();
      const auto: Cart["auto"] = b.back ? { state: "recovered", at: null } : b.sent >= 2 ? { state: "done", at: null } : { state: "next", at: new Date(now + (b.sent ? 24 - (b.h % 24) : Math.max(1, 3 - b.h)) * 3_600_000).toISOString() };
      return {
        id: String(i), name: names[i] ?? "", contact: "", channel: "email" as const,
        items: lines.reduce((a, x) => a + x.qty, 0), products: lines.map((x) => x.name), lines, city: b.c[ar ? 0 : 1],
        total: b.p.reduce((a, [k, q]) => a + SAMPLE_PRODUCTS[k][2] * q, 0),
        createdAt: at, updatedAt: at, reminders: b.sent, remindedAt: null, auto, recovered: !!b.back, order: null,
      };
    }).filter((_, i) => now - SAMPLE_CARTS[i].h * 3_600_000 >= since);
  }, [tour, now, tourNames, tourCarts, m.names, ar, range]);

  const all = tour ? samples : (carts ?? []);
  const hoursOf = (c: Cart) => (now ? Math.max(0, (now - new Date(c.updatedAt).getTime()) / 3_600_000) : 0);

  /* the top card: the server's sums for the whole period (server/storeCarts.ts listStoreCarts); the tour: its samples,
     summed the same way (a quarter of the last 30 days' came back) */
  const top: Stats = tour
    ? {
        count: all.length,
        open: all.filter((c) => !c.recovered).length,
        openValue: all.filter((c) => !c.recovered).reduce((a, c) => a + c.total, 0),
        recoveredCarts: all.filter((c) => c.recovered).length,
        reminded: all.filter((c) => c.reminders > 0).length,
        notReminded: all.filter((c) => !c.recovered && !c.reminders).length,
      }
    : stats;
  /* the list's filter, from the same sums, so it agrees with the card: every cart, the open ones never reminded, the open
     ones reminded, and the ones that came back with an order */
  const counts: Record<Filter, number> = {
    all: top.count,
    "is-left": top.notReminded,
    "is-reminded": Math.max(0, top.open - top.notReminded),
    "is-returned": top.recoveredCarts,
  };
  const rate = wholePercent(top.recoveredCarts, top.count);
  const on = tour || (autoOn && rem.on);

  /* how long ago a cart was left, as the mock-up says it */
  const ago = (h: number) => {
    if (h < 24) {
      const n = Math.max(1, Math.floor(h));
      return ar ? (n <= 1 ? "قبل ساعة" : n === 2 ? "قبل ساعتين" : `قبل ${n}${formOf(n) === "few" ? " ساعات" : " ساعة"}`) : n <= 1 ? "1 hour ago" : `${n} hours ago`;
    }
    const d = Math.max(1, jordanDaysAgo(now - h * 3_600_000, now));
    return ar ? (d === 1 ? "أمس" : `قبل ${arCount(d, { one: "يوم", two: "يومين", few: "أيام", many: "يومًا" })}`) : d === 1 ? "Yesterday" : `${d} days ago`;
  };
  const pieces = (n: number) => (ar ? arCount(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" }) : `${countNum(n)} ${n === 1 ? "product" : "products"}`);
  /* the «?» lines, with Diwan's numbers */
  /* (Arabic says «100 تذكير», «101 تذكير», not «تذكيرًا», after a whole hundred) */
  const reminders = (n: number) => (ar && (n === 0 || n >= 100) && n % 100 <= 2 ? `${countNum(n)} ${arManyAt(n, "تذكيرًا")}` : counted(t.nReminders, n));
  const limits = t.limits.map((l) => fill(l, { max: reminders(rem.max), gap: counted(t.nHours, rem.gapHours), store: reminders(rem.storeDay), address: reminders(rem.addressDay) }));

  const firstLoad = !tour && (!live || (loading && carts === null));
  const leftLine = top.open ? (top.notReminded ? counted(t.leftSome, top.open, { k: counted(t.leftK, top.notReminded) }) : counted(t.leftAll, top.open)) : "";
  /* the status under the amount: every open cart reminded (as before), else whether the automatic reminders are going.
     With no open cart (none at all, or every one came back with an order) «every cart got a reminder» would be true only
     in words, so the real state shows then. A closed store comes first: its reminders wait, whatever else is true */
  const allDone = top.open > 0 && top.notReminded === 0;
  const held = on && !tour ? autoHeld : null;
  const status = !tour && autoPlan ? t.autoPlan : held === "paused" ? t.autoOrders : held === "closed" ? t.autoClosed : allDone ? t.allDone : held === "full" ? t.autoFull : on ? t.autoOn : t.autoOff;
  const statusOn = !(autoPlan && !tour) && held !== "closed" && held !== "paused" && (allDone || on);

  return (
    <div className="dash min-h-screen bg-page">
      {/* PARITY: use <Pill> (the mock-up puts «السلات المتروكة / التذكيرات التلقائية» in the page, above the heading, as a
          gliding pill shared with the reminders page; until it lands they stay the top bar's tabs) */}
      <DashboardBar active="marketing" subtabs={m.tabs} subHrefs={["/marketing/abandoned-carts", "/marketing/reminders"]} activeSub={0} />

      <main data-lang-fade className="cz mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {/* PARITY: use <PageHead> (eyebrow with the page's icon, the title with its accent words, the line under it) */}
        <div className="cz-head">
          <div>
            <span className="cz-eyebrow">
              <TT d={P.cart} tint={P.cartBody} fill={P.wheels} size={15} />
              {t.eyebrow}
            </span>
            <h1>
              {t.title[0]}
              <em>{t.title[1]}</em>
              <LimitsHelp label={t.limitsOpen} lines={limits} />
              <InfoNote title={marketingNotes.carts.title[lang]} text={marketingNotes.carts[lang]} />
            </h1>
            <p>{t.sub}</p>
          </div>
          {/* the period (PARITY: use <Pill>) */}
          <div className="cz-seg cz-range" role="radiogroup" aria-label={t.period}>
            {r.ranges.map((name, i) => (
              <button key={name} type="button" role="radio" aria-checked={range === i} onClick={() => setRange(i)}>
                {name}
              </button>
            ))}
          </div>
        </div>

        {firstLoad && live ? (
          <div aria-busy="true" className="space-y-4">
            <div className="cz-sk h-[300px]" />
            <div className="cz-sk h-[420px]" />
          </div>
        ) : (
          <>
            {/* the money waiting in carts, and the road a cart takes (the owner's three frames); not while the period's
                carts could not be read (its sums are not known: the box under it says so and offers to try again) */}
            {(tour || !failed) && <HeroFrames lang={lang} cur={cur} top={top} rate={rate} line={leftLine} status={status} statusOn={statusOn} autoLabel={t.auto} replay={replay} />}

            {/* the carts: none at all (and the list did come), the app's one empty state on its own, exactly as before;
                else the owner's list (CartsList), the filter and one row per cart, with "Show more" under it */}
            {!tour && failed ? (
              <section className="cz-box">
                <div className="cz-empty">
                  <p>{t.loadFail}</p>
                  <button type="button" className="cz-exp mt-2" onClick={() => void read(range)}>{t.retry}</button>
                </div>
              </section>
            ) : all.length === 0 ? (
              <EmptyState icon={<TT d={P.cart} tint={P.cartBody} fill={P.wheels} size={48} />} title={t.empty} hint={t.emptyHint} />
            ) : (
              <CartsList
                lang={lang}
                carts={all}
                counts={counts}
                cur={cur}
                ago={ago}
                pieces={pieces}
                hoursOf={hoursOf}
                footer={
                  /* more carts than one page: how many are shown, and the next page */
                  !tour && carts && next ? (
                    <div className="flex flex-col items-center gap-2 text-center">
                      <p className="text-xs text-muted" aria-live="polite">{counted(t.showing, Math.max(stats.count, carts.length), { n: carts.length, m: Math.max(stats.count, carts.length) })}</p>
                      <button type="button" onClick={() => void loadMore()} disabled={moreLoading} className="cz-exp">
                        {moreLoading ? t.moreLoading : t.more}
                      </button>
                      {moreFailed && <p role="alert" className="text-xs text-rose-600">{t.moreFail}</p>}
                    </div>
                  ) : null
                }
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
