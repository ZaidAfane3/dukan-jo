"use client";

import "./carts.css";
import "./cartsFrames.css";
import Link from "next/link";
import { demoActive } from "./demoSandbox";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { brandName, content } from "./content";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { cleanOrder, parseList } from "./records";
import { initialOf } from "./safe";
import { usePageTitle } from "./pageTitle";
import { merchantCall, onServer } from "./merchantApi";
import { usePublicSettings } from "./platformPublic";
import { CART_REMINDER_DEFAULTS } from "./diwan/platformSettings";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";
import { EmptyState } from "./dash/EmptyState";
import { ArtLeft, ArtReminded, ArtReturned, Arrow, Cog, Tick } from "./cartsFramesArt";

/* Marketing > Abandoned carts, as the owner's mock-up of 8 Dec 2026 draws it (redesign/wip/carts-redesign.js), with the
   owner's top card of 16 Dec 2026 ("three frames", components/cartsFrames.css): the money waiting in carts on a Dark side,
   and the road a cart takes (left → reminded → came back) as three framed pictures with their counts; then the carts as
   cards, each with its products, its age and what its automatic reminders do next. Reminders are automatic only (owner,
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
type Filter = "all" | "hot" | "not" | "sent";
type Heat = "hot" | "warm" | "cold";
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
    autoClosed: "Automatic reminders wait: your store is closed",
    autoFull: "Your store sent its most reminders for today: the rest go later",
    auto: "Automatic reminders",
    road: "A cart's road",
    steps: [
      ["Left", "Products added, order not finished"],
      ["Reminded", "An email in your store's name"],
      ["Came back", "The customer finished the order"],
    ],
    heat: { hot: ["Hot", "Left today: the best time to remind"], warm: ["Cooling", "Left this week"], cold: ["Cold", "Left over a week ago"] },
    search: "Search a customer or product",
    filters: { all: "All", hot: "Hot", not: "Not reminded", sent: "Reminded" },
    sort: "Sort",
    newest: "Newest",
    highest: "Highest value",
    export: "Export",
    cols: ["Customer", "City", "Products", "Total", "Left", "Reminders"],
    file: "Abandoned carts",
    reminded: "Reminded",
    remindedN: { one: "Reminded ×{n}", two: "Reminded ×{n}", few: "Reminded ×{n}", many: "Reminded ×{n}" },
    empty: "No abandoned carts",
    emptyHint: "Carts customers leave before finishing an order show up here.",
    noMatch: "No carts match.",
    /* the real carts' own states (not in the mock-up's sample) */
    loadFail: "The carts couldn't load. Check your connection and try again.",
    retry: "Try again",
    more: "Show more",
    moreLoading: "Loading…",
    moreFail: "More carts couldn't load. Check your connection and try again.",
    /* counted by {m}, the period's carts */
    showing: {
      one: "Showing {n} of 1 cart. Search and filters look at the carts shown.",
      two: "Showing {n} of {m} carts. Search and filters look at the carts shown.",
      few: "Showing {n} of {m} carts. Search and filters look at the carts shown.",
      many: "Showing {n} of {m} carts. Search and filters look at the carts shown.",
    },
    recovered: "Recovered: order #{n}",
    /* what a cart's automatic reminders do next (server/storeCarts.ts autoOf) */
    nextMin: { one: "Reminder in 1 min", two: "Reminder in {n} min", few: "Reminder in {n} min", many: "Reminder in {n} min" },
    nextHours: { one: "Reminder in 1 h", two: "Reminder in {n} h", few: "Reminder in {n} h", many: "Reminder in {n} h" },
    nextDays: { one: "Reminder in 1 day", two: "Reminder in {n} days", few: "Reminder in {n} days", many: "Reminder in {n} days" },
    soon: "Its reminder is due: it goes out within its limits",
    full: "Its reminder is due: it goes once your store's daily limit allows",
    closed: "Its reminder waits until your store opens again",
    done: "All its reminders were sent",
    phone: "Can't be reminded (mobile only, WhatsApp coming soon)",
    off: "Reminders are off",
    before: "Left before reminders were turned on",
    missed: "Its reminder was held back over a day, so it won't be sent late",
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
    autoClosed: "التذكيرات التلقائية تنتظر: متجرك مغلق",
    autoFull: "أرسل متجرك أقصى عدد من التذكيرات لليوم: البقية تُرسل لاحقًا",
    auto: "التذكيرات التلقائية",
    road: "طريق السلة",
    steps: [
      ["تُركت", "أضاف العميل منتجات ولم يُكمل الطلب"],
      ["وصلها تذكير", "بريد إلكتروني باسم متجرك"],
      ["عادت واشترت", "أكمل العميل طلبه بعد التذكير"],
    ],
    heat: { hot: ["ساخنة", "تُركت اليوم: أفضل وقت للتذكير"], warm: ["تبرد", "تُركت هذا الأسبوع"], cold: ["باردة", "تُركت منذ أكثر من أسبوع"] },
    search: "ابحث بالعميل أو المنتج",
    filters: { all: "الكل", hot: "ساخنة", not: "لم يصلها تذكير", sent: "وصلها تذكير" },
    sort: "الترتيب",
    newest: "الأحدث",
    highest: "الأعلى قيمة",
    export: "تصدير",
    cols: ["العميل", "المدينة", "المنتجات", "الإجمالي", "تُركت", "التذكيرات"],
    file: "السلات المتروكة",
    reminded: "ذُكِّر",
    remindedN: { one: "ذُكِّر مرة", two: "ذُكِّر مرتين", few: "ذُكِّر {n} مرات", many: "ذُكِّر {n} مرة" },
    empty: "لا توجد سلات متروكة",
    emptyHint: "ستظهر هنا السلات التي يتركها العملاء قبل إكمال الطلب.",
    noMatch: "لا توجد سلات مطابقة.",
    loadFail: "تعذّر تحميل السلات. تحقّق من اتصالك وحاول مجددًا.",
    retry: "حاول مجددًا",
    more: "عرض المزيد",
    moreLoading: "جارٍ التحميل…",
    moreFail: "تعذّر تحميل المزيد من السلات. تحقّق من اتصالك وحاول مجددًا.",
    showing: {
      one: "يظهر {n} من سلة واحدة. البحث والتصفية يشملان السلات الظاهرة.",
      two: "يظهر {n} من سلتين. البحث والتصفية يشملان السلات الظاهرة.",
      few: "يظهر {n} من {m} سلات. البحث والتصفية يشملان السلات الظاهرة.",
      many: "يظهر {n} من {m} سلة. البحث والتصفية يشملان السلات الظاهرة.",
    },
    recovered: "استُردت: الطلب رقم {n}",
    nextMin: { one: "سيصله تذكير بعد دقيقة", two: "سيصله تذكير بعد دقيقتين", few: "سيصله تذكير بعد {n} دقائق", many: "سيصله تذكير بعد {n} دقيقة" },
    nextHours: { one: "سيصله تذكير بعد ساعة", two: "سيصله تذكير بعد ساعتين", few: "سيصله تذكير بعد {n} ساعات", many: "سيصله تذكير بعد {n} ساعة" },
    nextDays: { one: "سيصله تذكير بعد يوم", two: "سيصله تذكير بعد يومين", few: "سيصله تذكير بعد {n} أيام", many: "سيصله تذكير بعد {n} يومًا" },
    soon: "حان موعد تذكيره، ويُرسل ضمن الحدود اليومية",
    full: "حان موعد تذكيره، ويُرسل حين يسمح حد متجرك اليومي",
    closed: "ينتظر تذكيره حتى يُفتح متجرك من جديد",
    done: "وصلته كل التذكيرات",
    phone: "لا يمكن تذكيره (رقم جوال فقط، واتساب قريبًا)",
    off: "التذكيرات متوقفة",
    before: "تُركت قبل تشغيل التذكيرات",
    missed: "تأخّر تذكيره أكثر من يوم، فلن يُرسل متأخرًا",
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
const SAMPLE_CARTS: { c: [string, string]; h: number; p: [number, number][]; sent: number }[] = [
  { c: ["عمّان", "Amman"], h: 2, p: [[0, 1], [5, 1]], sent: 0 },
  { c: ["إربد", "Irbid"], h: 9, p: [[1, 2]], sent: 0 },
  { c: ["الزرقاء", "Zarqa"], h: 30, p: [[2, 1], [3, 1], [5, 2]], sent: 1 },
  { c: ["السلط", "Salt"], h: 52, p: [[4, 1]], sent: 1 },
  { c: ["عمّان", "Amman"], h: 96, p: [[0, 1], [1, 1]], sent: 2 },
  { c: ["مادبا", "Madaba"], h: 150, p: [[3, 2], [5, 1]], sent: 0 },
  { c: ["العقبة", "Aqaba"], h: 260, p: [[5, 1]], sent: 0 },
  { c: ["عمّان", "Amman"], h: 410, p: [[2, 1], [4, 1]], sent: 1 },
];
/* the days each period reaches back, for the samples (the real carts are picked by the server) */
const RANGE_DAYS = [7, 30, 31];

/* ---------- icons ---------- */
const P = {
  cart: "M2 3H3.2192C3.6781 3 4.0781 3.3123 4.1894 3.7575L5 7M5 7H20.9978C21.7204 7 22.2044 7.74289 21.9126 8.40393L19.2632 14.4039C19.1032 14.7662 18.7445 15 18.3484 15H7.78078C7.32191 15 6.92193 14.6877 6.81063 14.2425L5 7Z",
  cartBody: "M5 7H20.9978C21.7204 7 22.2044 7.74289 21.9126 8.40393L19.2632 14.4039C19.1032 14.7662 18.7445 15 18.3484 15H7.78078C7.32191 15 6.92193 14.6877 6.81063 14.2425L5 7Z",
  wheels: "M10.5 20.5C10.5 21.3284 9.8284 22 9 22C8.1716 22 7.5 21.3284 7.5 20.5C7.5 19.6716 8.1716 19 9 19C9.8284 19 10.5 19.6716 10.5 20.5ZM18.5 20.5C18.5 21.3284 17.8284 22 17 22C16.1716 22 15.5 21.3284 15.5 20.5C15.5 19.6716 16.1716 19 17 19C17.8284 19 18.5 19.6716 18.5 20.5Z",
  bell: "M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3ZM10.2679 20C10.6252 20.6188 11.2855 21 12 21C12.7145 21 13.3748 20.6188 13.7321 20M21 8C21 6.22 20.4722 4.48 19.4833 3M3 8C3 6.22 3.5278 4.48 4.5167 3",
  bellBody: "M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3Z",
  search: "M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10ZM15 15L21 21",
  searchBody: "M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10Z",
  down: "M12 3V14M8 10L12 14L16 10M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18",
  downTray: "M4 18H20V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19Z",
  check: "M5 12L9.66667 17L19 7",
  flame: "M16 2C16 4.1637 16.7018 6.269 18 8C19.2982 9.731 20 11.8363 20 14C20 18.4183 16.4183 22 12 22C7.5817 22 4 18.4183 4 14C4 12.8318 4.2558 11.6778 4.7495 10.6191C4.9138 10.2668 5.2672 10.0417 5.6558 10.0417C6.2081 10.0417 6.6558 10.4894 6.6558 11.0417C6.6558 11.2172 6.6096 11.3897 6.5219 11.5417C6.3463 11.8457 6.2539 12.1906 6.2539 12.5417C6.2539 13.6462 7.1494 14.5417 8.2539 14.5417C9.3585 14.5417 10.2539 13.6462 10.2539 12.5417C10.2539 8.2798 12.4181 4.3095 16 2Z",
};

/** One line icon (the mock-up's plain ones) */
function Ico({ d, size = 18, fill }: { d: string; size?: number; fill?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d={d} />
      {fill && <path d={fill} fill="currentColor" stroke="none" />}
    </svg>
  );
}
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

/** An amount as the mock-up writes it: two decimals, thousands with commas, Latin digits */
const money = (n: number) => Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
const formOf = (n: number): Form => {
  const rest = n % 100;
  return n === 1 ? "one" : n === 2 ? "two" : rest >= 3 && rest <= 10 ? "few" : "many";
};
/** A count in its counted form (the page's words), {n} filled with it, and any other {name} from `v` */
const counted = (w: Record<Form, string>, n: number, v: Record<string, string | number> = {}) => fill(w[formOf(n)], { n, ...v });
/* a cart's heat: left today, this week, or longer ago (by its last change) */
const heatOf = (hours: number): Heat => (hours <= 24 ? "hot" : hours <= 24 * 7 ? "warm" : "cold");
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
  /* the mock-up starts on the last 30 days */
  const [range, setRange] = useState(1);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"new" | "value">("new");
  /* a signed-in merchant's store (not the tour): its real carts, from Bastah's server (null: not read yet, or failed) */
  const [live, setLive] = useState(false);
  const [carts, setCarts] = useState<Cart[] | null>(null);
  const [stats, setStats] = useState<Stats>(NO_STATS);
  /* whether the store's automatic reminders are on (its switch and Diwan's), and while on, whether they wait: the store
     is closed, or it sent its most for today */
  const [autoOn, setAutoOn] = useState(false);
  const [autoHeld, setAutoHeld] = useState<"closed" | "full" | null>(null);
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
      setAutoHeld(res.data.auto?.closed === true ? "closed" : res.data.auto?.full === true ? "full" : null);
      shown(rg);
    } else {
      setCarts(null);
      setNext(null);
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
    const names = tourNames.length ? m.names.map((n, i) => tourNames[i] ?? n) : m.names;
    return SAMPLE_CARTS.map((b, i) => {
      const lines = b.p.map(([k, q]) => ({ name: SAMPLE_PRODUCTS[k][ar ? 0 : 1], qty: q, image: "" }));
      const at = new Date(now - b.h * 3_600_000).toISOString();
      const auto: Cart["auto"] = b.sent >= 2 ? { state: "done", at: null } : { state: "next", at: new Date(now + (b.sent ? 24 - (b.h % 24) : Math.max(1, 3 - b.h)) * 3_600_000).toISOString() };
      return {
        id: String(i), name: names[i] ?? "", contact: "", channel: "email" as const,
        items: lines.reduce((a, x) => a + x.qty, 0), products: lines.map((x) => x.name), lines, city: b.c[ar ? 0 : 1],
        total: b.p.reduce((a, [k, q]) => a + SAMPLE_PRODUCTS[k][2] * q, 0),
        createdAt: at, updatedAt: at, reminders: b.sent, remindedAt: null, auto, recovered: false, order: null,
      };
    }).filter((_, i) => SAMPLE_CARTS[i].h <= RANGE_DAYS[range] * 24);
  }, [tour, now, tourNames, m.names, ar, range]);

  const all = tour ? samples : (carts ?? []);
  const hoursOf = (c: Cart) => (now ? Math.max(0, (now - new Date(c.updatedAt).getTime()) / 3_600_000) : 0);

  /* the top card: the server's sums for the whole period (the tour: its samples, a quarter came back) */
  const top: Stats = tour
    ? {
        count: all.length,
        open: all.length,
        openValue: all.reduce((a, c) => a + c.total, 0),
        recoveredCarts: Math.round(all.length * 0.25),
        reminded: all.filter((c) => c.reminders > 0).length,
        notReminded: all.filter((c) => !c.reminders).length,
      }
    : stats;
  const rate = top.count ? Math.round((top.recoveredCarts / top.count) * 100) : 0;
  const on = tour || (autoOn && rem.on);

  /* how long ago a cart was left, as the mock-up says it */
  const ago = (h: number) => {
    if (h < 24) {
      const n = Math.max(1, Math.floor(h));
      return ar ? (n <= 1 ? "قبل ساعة" : n === 2 ? "قبل ساعتين" : `قبل ${n}${formOf(n) === "few" ? " ساعات" : " ساعة"}`) : n <= 1 ? "1 hour ago" : `${n} hours ago`;
    }
    const d = Math.round(h / 24);
    return ar ? (d === 1 ? "أمس" : d === 2 ? "قبل يومين" : `قبل ${d}${formOf(d) === "few" ? " أيام" : " يومًا"}`) : d === 1 ? "Yesterday" : `${d} days ago`;
  };
  const pieces = (n: number) => (ar ? (n === 1 ? "منتج واحد" : n === 2 ? "منتجان" : `${n} ${formOf(n) === "few" ? "منتجات" : "منتجًا"}`) : `${n} ${n === 1 ? "product" : "products"}`);
  /* the first product's name, and how many more ("" when it is the only one). Apart, so the name (typed by the merchant,
     in either language) is isolated from the words around it and never swaps places with them */
  const firstOf = (c: Cart): [string, string] => {
    const names = c.lines.length ? c.lines.map((x) => x.name) : c.products;
    const o = names.length - 1;
    if (o <= 0) return [names[0] ?? "", ""];
    return [names[0], ar ? (o === 1 ? " ومنتج آخر" : o === 2 ? " ومنتجان آخران" : formOf(o) === "few" ? ` و${o} منتجات أخرى` : ` و${o} منتجًا آخر`) : ` + ${o} more`];
  };
  const nameOf = (c: Cart) => c.name || c.contact;

  const count = (f: Filter) => all.filter((c) => (f === "hot" ? heatOf(hoursOf(c)) === "hot" : f === "not" ? !c.reminders : f === "sent" ? c.reminders > 0 : true)).length;
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found = all.filter((c) => {
      if (filter === "not" && c.reminders) return false;
      if (filter === "sent" && !c.reminders) return false;
      if (filter === "hot" && heatOf(hoursOf(c)) !== "hot") return false;
      if (!q) return true;
      /* a cart is found by its customer's name, email or mobile, or one of its products */
      return [c.name, c.contact, ...c.products].some((x) => x.toLowerCase().includes(q));
    });
    /* newest: the latest change first (as the server sends them); highest value: the biggest total first */
    return sort === "value" ? [...found].sort((a, b) => b.total - a.total) : [...found].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, query, filter, sort, now]);

  /* what a cart's automatic reminders do next, as its card says it ("" for a recovered cart: its own line says so) */
  const autoLine = (c: Cart): string => {
    const s = c.auto?.state;
    if (s === "next" && c.auto.at && now) {
      const min = Math.max(1, Math.ceil((new Date(c.auto.at).getTime() - now) / 60_000));
      if (min < 60) return counted(t.nextMin, min);
      const h = Math.round(min / 60);
      return h < 48 ? counted(t.nextHours, h) : counted(t.nextDays, Math.round(h / 24));
    }
    if (s === "next" || s === "soon") return t.soon;
    if (s === "full" || s === "closed" || s === "done" || s === "phone" || s === "off" || s === "before" || s === "missed") return t[s];
    return "";
  };

  /* the «?» lines, with Diwan's numbers */
  /* (Arabic says «100 تذكير», «101 تذكير», not «تذكيرًا», after a whole hundred) */
  const reminders = (n: number) => (ar && n >= 100 && n % 100 <= 2 ? `${n} تذكير` : counted(t.nReminders, n));
  const limits = t.limits.map((l) => fill(l, { max: reminders(rem.max), gap: counted(t.nHours, rem.gapHours), store: reminders(rem.storeDay), address: reminders(rem.addressDay) }));

  /* Download the carts shown, as the mock-up names its columns and the file */
  const exportCsv = () => {
    const rows = [t.cols.join(",")];
    for (const c of list) {
      const who = c.name ? (c.contact ? `${c.name} (${c.contact})` : c.name) : c.contact;
      const row = [who, c.city, (c.lines.length ? c.lines : c.products.map((name) => ({ name, qty: 1 }))).map((x) => `${x.name} ×${x.qty}`).join(" / "), money(c.total), ago(hoursOf(c)), String(c.reminders)];
      /* a cell that starts like a formula (= + - @, tab, return) gets a ' first, so Excel shows it instead of running it:
         the names are typed by store visitors */
      rows.push(row.map((v) => `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`).join(","));
    }
    const url = URL.createObjectURL(new Blob(["﻿" + rows.join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${t.file} ${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const firstLoad = !tour && (!live || (loading && carts === null));
  const leftLine = top.open ? (top.notReminded ? counted(t.leftSome, top.open, { k: counted(t.leftK, top.notReminded) }) : counted(t.leftAll, top.open)) : "";
  /* the status under the amount: every open cart reminded (as before), else whether the automatic reminders are going.
     With no open cart (none at all, or every one came back with an order) «every cart got a reminder» would be true only
     in words, so the real state shows then. A closed store comes first: its reminders wait, whatever else is true */
  const allDone = top.open > 0 && top.notReminded === 0;
  const held = on && !tour ? autoHeld : null;
  const status = held === "closed" ? t.autoClosed : allDone ? t.allDone : held === "full" ? t.autoFull : on ? t.autoOn : t.autoOff;
  const statusOn = held !== "closed" && (allDone || on);
  const filters: Filter[] = ["all", "hot", "not", "sent"];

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
            {/* the money waiting in carts, and the road a cart takes (the owner's three frames) */}
            <HeroFrames lang={lang} cur={cur} top={top} rate={rate} line={leftLine} status={status} statusOn={statusOn} autoLabel={t.auto} replay={replay} />

            {/* the tools, then the carts; no cart at all (and the list did come): the app's one empty state on its own,
                without the search, filters, sort and export above it (nothing to look through; owner, 16 Dec 2026) */}
            {!(!tour && failed) && all.length === 0 ? (
              <EmptyState icon={<TT d={P.cart} tint={P.cartBody} fill={P.wheels} size={48} />} title={t.empty} hint={t.emptyHint} />
            ) : (
            <section className="cz-box">
              <div className="cz-tools">
                <label className="cz-q">
                  <TT d={P.search} tint={P.searchBody} size={20} />
                  <input type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search} />
                </label>
                {/* PARITY: use <Pill> (the chips, the sort) */}
                <div className="cz-chips" role="radiogroup" aria-label={t.filters.all}>
                  {filters.map((f) => (
                    <button key={f} type="button" role="radio" aria-checked={filter === f} className="cz-chip" onClick={() => setFilter(f)}>
                      {t.filters[f]}
                      <i>{count(f)}</i>
                    </button>
                  ))}
                </div>
                <div className="cz-seg cz-sort" role="radiogroup" aria-label={t.sort}>
                  <button type="button" role="radio" aria-checked={sort === "new"} onClick={() => setSort("new")}>{t.newest}</button>
                  <button type="button" role="radio" aria-checked={sort === "value"} onClick={() => setSort("value")}>{t.highest}</button>
                </div>
                <button type="button" className="cz-exp" onClick={exportCsv} disabled={list.length === 0}>
                  <TT d={P.down} tint={P.downTray} size={20} />
                  {t.export}
                </button>
              </div>

              {!tour && failed ? (
                <div className="cz-empty">
                  <p>{t.loadFail}</p>
                  <button type="button" className="cz-exp mt-2" onClick={() => void read(range)}>{t.retry}</button>
                </div>
              ) : list.length === 0 ? (
                <EmptyState compact live icon={<TT d={P.cart} tint={P.cartBody} fill={P.wheels} size={32} />} hint={t.noMatch} />
              ) : (
                <div className="cz-grid">
                  {list.map((c, i) => {
                    const h = hoursOf(c);
                    const heat = heatOf(h);
                    const [heatName, heatTip] = t.heat[heat];
                    const pics = c.lines.length ? c.lines : c.products.map((name) => ({ name, qty: 1, image: "" }));
                    const extra = pics.length > 3 ? pics.length - 3 : 0;
                    const name = nameOf(c);
                    const what = autoLine(c);
                    /* (due but held by the store's daily limit still goes; a closed store's waits) */
                    const going = c.auto?.state === "next" || c.auto?.state === "soon" || c.auto?.state === "full";
                    return (
                      <article key={c.id} className="cz-card" style={{ animationDelay: `${Math.min(i * 0.05, 0.4)}s` }}>
                        <header>
                          <span className="cz-av" aria-hidden>{initialOf(name)}</span>
                          <div>
                            {/* a cart with no name shows its email or mobile, written left to right */}
                            <b dir={c.name ? undefined : "ltr"} className={c.name ? undefined : "rtl:text-right"} title={c.name && c.contact ? c.contact : undefined}>{name}</b>
                            {/* the city is what the customer picked, maybe in the other language: isolated, as the name is */}
                            <small>
                              {c.city && (
                                <>
                                  <bdi>{c.city}</bdi> ·{" "}
                                </>
                              )}
                              {ago(h)}
                            </small>
                          </div>
                          <span className={`cz-heat ${heat}`} title={heatTip}>
                            {heat === "hot" && <Ico d={P.flame} size={13} />}
                            {heatName}
                            <span className="sr-only">: {heatTip}</span>
                          </span>
                        </header>
                        <div className="cz-prods">
                          <div className="cz-stack">
                            {pics.slice(0, 3).map((x, k) => (
                              <ProductPhoto key={k} src={x.image} hue={noPhotoHue((Number(c.id) || 0) * 3 + k + 1)} className="cz-thumb" />
                            ))}
                            {extra > 0 && <span className="cz-more">+{extra}</span>}
                          </div>
                          <div className="cz-pn">
                            <span>
                              <bdi>{firstOf(c)[0]}</bdi>
                              {firstOf(c)[1]}
                            </span>
                            <small>{pieces(c.items)}</small>
                          </div>
                        </div>
                        <footer>
                          <b className="cz-tot">
                            <span dir="ltr">{money(c.total)}</span> <small>{cur}</small>
                          </b>
                          {c.reminders > 0 && (
                            <span className="cz-sent">
                              <Ico d={P.check} size={14} />
                              {c.reminders > 1 ? counted(t.remindedN, c.reminders) : t.reminded}
                            </span>
                          )}
                          {c.recovered ? (
                            <span className="cz-back">
                              <Ico d={P.check} size={14} />
                              {fill(t.recovered, { n: c.order ?? "" })}
                            </span>
                          ) : (
                            what && (
                              /* what its automatic reminders do next: no button, they go by themselves */
                              <span className={`cz-auto${going ? " going" : ""}`}>
                                {going && <TT d={P.bell} tint={P.bellBody} size={16} />}
                                {what}
                              </span>
                            )
                          )}
                        </footer>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* more carts than one page: how many are shown, and the next page */}
              {!tour && carts && next && (
                <div className="mt-4 flex flex-col items-center gap-2 text-center">
                  <p className="text-xs text-muted" aria-live="polite">{counted(t.showing, Math.max(stats.count, carts.length), { n: carts.length, m: Math.max(stats.count, carts.length) })}</p>
                  <button type="button" onClick={() => void loadMore()} disabled={moreLoading} className="cz-exp">
                    {moreLoading ? t.moreLoading : t.more}
                  </button>
                  {moreFailed && <p role="alert" className="text-xs text-rose-600">{t.moreFail}</p>}
                </div>
              )}
            </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
