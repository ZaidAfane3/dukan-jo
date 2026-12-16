"use client";

import "./carts.css";
import { demoActive } from "./demoSandbox";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { brandName, content } from "./content";
import { DashboardBar } from "./DashboardBar";
import { pushNotification } from "./notifications";
import { usePrefs } from "./Prefs";
import { cleanOrder, parseList } from "./records";
import { initialOf } from "./safe";
import { AnimatedNumber } from "./reportBits";
import { usePageTitle } from "./pageTitle";
import { merchantCall, onServer } from "./merchantApi";
import { usePublicSettings } from "./platformPublic";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";

/* Marketing > Abandoned carts, as the owner's mock-up of 8 Dec 2026 draws it (redesign/wip/carts-redesign.js): one dark
   card with the money waiting in carts and «ذكّر الكل», the road a cart takes (left → reminded → came back), then the
   carts as cards, each with its products, its age and one reminder button. The carts are the store's real ones
   (server/storeCarts.ts, GET /api/abandoned-carts); the platform tour shows the mock-up's sample carts instead. Diwan can
   switch reminders, and «ذكّر الكل», off for every store (platform setting cart_reminders): their buttons go. */

/* A cart customers left on the merchant's live store (server/storeCarts.ts CartRow), or one of the tour's samples */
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
  nextAt: string | null;
  canRemind: boolean;
  recovered: boolean;
  order: number | null;
};

type Stats = { count: number; open: number; openValue: number; recoveredCarts: number; reminded: number; notReminded: number; remindable: number };
const NO_STATS: Stats = { count: 0, open: 0, openValue: 0, recoveredCarts: 0, reminded: 0, notReminded: 0, remindable: 0 };
type Filter = "all" | "hot" | "not" | "sent";
type Heat = "hot" | "warm" | "cold";

/* the page's words, the mock-up's own in both languages */
const words = {
  en: {
    eyebrow: "Marketing",
    title: ["Carts waiting for ", "their owners"],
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
    remindAll: { one: "Remind 1 cart now", two: "Remind both now", few: "Remind all {n} now", many: "Remind all {n} now" },
    allDone: "Every cart got a reminder",
    auto: "Automatic reminders",
    ringLabel: "{p}% of carts came back",
    cameBack: "came back and bought",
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
    remind: "Remind",
    again: "Remind again",
    reminded: "Reminded",
    remindedN: { one: "Reminded ×{n}", two: "Reminded ×{n}", few: "Reminded ×{n}", many: "Reminded ×{n}" },
    sentTitle: "Reminder sent",
    sentLine: "{name} · an email in your store's name",
    allTitle: { one: "1 reminder sent", two: "{n} reminders sent", few: "{n} reminders sent", many: "{n} reminders sent" },
    allLine: "Each customer got an email in your store's name",
    /* «remind all» goes on in the background (one email every second or so): said when it starts, or is still going */
    allStarted: { one: "Sending 1 reminder", two: "Sending {n} reminders", few: "Sending {n} reminders", many: "Sending {n} reminders" },
    allGoing: "One by one, in your store's name. The list updates as they go.",
    allRunning: "Reminders are already being sent",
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
    sending: "Sending…",
    whatsapp: "WhatsApp: coming soon",
    whatsappTip: "This customer left only a mobile number. Reminders by WhatsApp are coming soon.",
    maxed: "3 reminders sent",
    maxedTip: "A cart gets at most 3 reminders.",
    waitMin: { one: "Again in {n} min", two: "Again in {n} min", few: "Again in {n} min", many: "Again in {n} min" },
    waitHours: { one: "Again in {n} h", two: "Again in {n} h", few: "Again in {n} h", many: "Again in {n} h" },
    waitTip: "One reminder a day per cart, once the customer has left it for an hour.",
    stub: "Email isn't set up on this server: the reminder was written to the server's console instead, nothing was sent.",
    missed: {
      one: "1 cart couldn't be reminded: {why}",
      two: "{n} carts couldn't be reminded: {why}",
      few: "{n} carts couldn't be reminded: {why}",
      many: "{n} carts couldn't be reminded: {why}",
    },
    why: {
      "no-sender": "Email isn't set up yet, so the reminder couldn't be sent.",
      failed: "The email couldn't be sent. Try again later.",
      wait: "This cart was reminded less than a day ago.",
      max: "This cart already got 3 reminders, the most.",
      recovered: "This customer already placed the order.",
      active: "The customer is still shopping. Try again in an hour.",
      closed: "Your store isn't open now, so the link in the email wouldn't work.",
      "no-email": "This customer left only a mobile number.",
      "slow-down": "Too many reminders for now. Try again tomorrow.",
      busy: "Email is busy right now. Remind the rest in a few minutes.",
      suspended: "Your store is suspended, so nothing can be sent.",
      off: "Cart reminders are switched off for now.",
      none: "This cart is no longer there.",
      offline: "Couldn't reach the server. Check your connection and try again.",
    } as Record<string, string>,
  },
  ar: {
    eyebrow: "التسويق",
    title: ["سلات تنتظر ", "عودة أصحابها"],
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
    remindAll: { one: "ذكّر السلة الآن", two: "ذكّر السلتين الآن", few: "ذكّر الـ{n} الآن", many: "ذكّر الـ{n} الآن" },
    allDone: "كل السلات وصلها تذكير",
    auto: "التذكيرات التلقائية",
    ringLabel: "عادت {p}% من السلات",
    cameBack: "عادت واشترت",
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
    remind: "ذكّر",
    again: "ذكّر مرة أخرى",
    reminded: "ذُكِّر",
    remindedN: { one: "ذُكِّر مرة", two: "ذُكِّر مرتين", few: "ذُكِّر {n} مرات", many: "ذُكِّر {n} مرة" },
    sentTitle: "أُرسل التذكير",
    sentLine: "{name} · بريد إلكتروني باسم متجرك",
    allTitle: { one: "أُرسل تذكير واحد", two: "أُرسل تذكيران", few: "أُرسلت {n} تذكيرات", many: "أُرسل {n} تذكيرًا" },
    allLine: "وصل كل عميل بريد باسم متجرك",
    allStarted: { one: "جارٍ إرسال تذكير واحد", two: "جارٍ إرسال تذكيرين", few: "جارٍ إرسال {n} تذكيرات", many: "جارٍ إرسال {n} تذكيرًا" },
    allGoing: "واحدًا تلو الآخر باسم متجرك، والقائمة تتحدّث أثناء الإرسال.",
    allRunning: "التذكيرات قيد الإرسال الآن",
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
    sending: "جارٍ الإرسال…",
    whatsapp: "واتساب: قريبًا",
    whatsappTip: "ترك هذا العميل رقم جواله فقط. التذكير عبر واتساب قريبًا.",
    maxed: "أُرسلت 3 تذكيرات",
    maxedTip: "تحصل السلة على 3 تذكيرات كحد أقصى.",
    waitMin: { one: "مجددًا بعد دقيقة", two: "مجددًا بعد دقيقتين", few: "مجددًا بعد {n} دقائق", many: "مجددًا بعد {n} دقيقة" },
    waitHours: { one: "مجددًا بعد ساعة", two: "مجددًا بعد ساعتين", few: "مجددًا بعد {n} ساعات", many: "مجددًا بعد {n} ساعة" },
    waitTip: "تذكير واحد في اليوم لكل سلة، بعد أن يتركها العميل ساعة.",
    stub: "البريد غير مفعّل على هذا الخادم: كُتب التذكير في سجل الخادم بدلًا من إرساله، ولم يُرسل شيء.",
    missed: {
      one: "تعذّر تذكير سلة واحدة: {why}",
      two: "تعذّر تذكير سلتين: {why}",
      few: "تعذّر تذكير {n} سلات: {why}",
      many: "تعذّر تذكير {n} سلة: {why}",
    },
    why: {
      "no-sender": "لم يُفعّل إرسال البريد بعد، فلم يُرسل التذكير.",
      failed: "تعذّر إرسال البريد. حاول لاحقًا.",
      wait: "أُرسل تذكير لهذه السلة قبل أقل من يوم.",
      max: "وصلت هذه السلة 3 تذكيرات، وهو الحد الأقصى.",
      recovered: "أكمل هذا العميل طلبه بالفعل.",
      active: "ما زال العميل يتسوّق. حاول بعد ساعة.",
      closed: "متجرك غير مفتوح الآن، فلن يعمل الرابط في الرسالة.",
      "no-email": "ترك هذا العميل رقم جواله فقط.",
      "slow-down": "أرسلت تذكيرات كثيرة الآن. حاول غدًا.",
      busy: "خدمة البريد مشغولة الآن. ذكّر الباقي بعد دقائق.",
      suspended: "متجرك موقوف، فلا يمكن إرسال شيء.",
      off: "تذكير السلات متوقف حاليًا.",
      none: "لم تعد هذه السلة موجودة.",
      offline: "تعذّر الوصول إلى الخادم. تحقّق من اتصالك وحاول مجددًا.",
    } as Record<string, string>,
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
  send: "M22 2L17.4921 17.236C17.3665 17.6608 16.9762 17.9523 16.5332 17.9523C16.2028 17.9523 15.8937 17.7891 15.7074 17.5162L12.2841 12.502C12.0733 12.1933 11.8067 11.9267 11.498 11.7159L6.4838 8.2926C6.2109 8.1063 6.0477 7.7972 6.0477 7.4668C6.0477 7.0238 6.3392 6.6335 6.764 6.5079L22 2ZM11.9652 12.0348L22 2M2 22L6.5 17.5M2 16L5.5 12.5M8 22L11.5 18.5",
  search: "M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10ZM15 15L21 21",
  searchBody: "M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10Z",
  down: "M12 3V14M8 10L12 14L16 10M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18",
  downTray: "M4 18H20V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19Z",
  check: "M5 12L9.66667 17L19 7",
  flame: "M16 2C16 4.1637 16.7018 6.269 18 8C19.2982 9.731 20 11.8363 20 14C20 18.4183 16.4183 22 12 22C7.5817 22 4 18.4183 4 14C4 12.8318 4.2558 11.6778 4.7495 10.6191C4.9138 10.2668 5.2672 10.0417 5.6558 10.0417C6.2081 10.0417 6.6558 10.4894 6.6558 11.0417C6.6558 11.2172 6.6096 11.3897 6.5219 11.5417C6.3463 11.8457 6.2539 12.1906 6.2539 12.5417C6.2539 13.6462 7.1494 14.5417 8.2539 14.5417C9.3585 14.5417 10.2539 13.6462 10.2539 12.5417C10.2539 8.2798 12.4181 4.3095 16 2Z",
  gear: "M12 4C16.4182 4 20 7.58 20 12M12 4C7.5818 4 4 7.58 4 12M12 4V2M20 12C20 16.42 16.4182 20 12 20M20 12H22M20 12H14M12 20C7.5818 20 4 16.42 4 12M12 20V22M4 12H2M14 12C14 10.9 13.1046 10 12 10C10.8954 10 10 10.9 10 12C10 13.1 10.8954 14 12 14C13.1046 14 14 13.1 14 12ZM7 3.35L8 5.08L10.8366 10M16 18.94L17 20.67M3.3373 7L5.0693 8M18.9257 16L20.6578 17M3.3422 17L5.0743 16M18.9307 8L20.6628 7M7 20.67L8 18.94L10.854 14M16 5.08L17 3.35",
  mail: "M3 7C3 5.89543 3.89543 5 5 5H19C20.1046 5 21 5.89543 21 7V17C21 18.1046 20.1046 19 19 19H5C3.89543 19 3 18.1046 3 17V7ZM3 7L12 13L21 7",
};

/** One line icon (the mock-up's plain ones, on the dark card and the dark buttons). `fill`: drawn filled instead */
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
/* which counted form a number takes, as Arabic counts (components/notifications.ts remindAllText): 1, 2, 3 to 10, and
   11 and up (by the last two digits: 103 is "few"). English uses "one" for 1 and the same words for the rest */
type Form = "one" | "two" | "few" | "many";
const formOf = (n: number): Form => {
  const rest = n % 100;
  return n === 1 ? "one" : n === 2 ? "two" : rest >= 3 && rest <= 10 ? "few" : "many";
};
/** A count in its counted form (the page's words), {n} filled with it, and any other {name} from `v` */
const counted = (w: Record<Form, string>, n: number, v: Record<string, string | number> = {}) => fill(w[formOf(n)], { n, ...v });
/* a cart's heat: left today, this week, or longer ago (by its last change) */
const heatOf = (hours: number): Heat => (hours <= 24 ? "hot" : hours <= 24 * 7 ? "warm" : "cold");

export function AbandonedCarts() {
  const { lang } = usePrefs();
  const m = content[lang].marketing;
  const r = content[lang].reports;
  const t = words[lang];
  const ar = lang === "ar";
  const cur = ar ? "د.أ" : "JOD";
  const settings = usePublicSettings().cart_reminders;
  /* Diwan's switches: reminders at all, and «remind all» (which needs them) */
  const canRemind = settings.on;
  const canRemindAll = settings.on && settings.remindAll;

  /* In the platform tour the carts are the mock-up's samples, and reminders are only acted out */
  const [tour, setTour] = useState(false);
  const [tourNames, setTourNames] = useState<string[]>([]);
  const [sampleSent, setSampleSent] = useState<Record<string, number>>({});
  /* the mock-up starts on the last 30 days */
  const [range, setRange] = useState(1);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"new" | "value">("new");
  const [toast, setToast] = useState<{ title: string; line?: string } | null>(null);
  /* the cart that just got a reminder pulses green */
  const [flash, setFlash] = useState<string | null>(null);
  /* after a reminder the card and the road change in place, without drawing themselves again */
  const [still, setStill] = useState(false);
  /* a signed-in merchant's store (not the tour): its real carts, from Bastah's server (null: not read yet, or failed) */
  const [live, setLive] = useState(false);
  const [carts, setCarts] = useState<Cart[] | null>(null);
  const [stats, setStats] = useState<Stats>(NO_STATS);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  /* where the next page of carts starts (null: all are shown), and its loading */
  const [next, setNext] = useState<string | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  /* the cart whose reminder is on its way, and «remind all» on its way */
  const [sending, setSending] = useState<string | null>(null);
  const [sendingAll, setSendingAll] = useState(false);
  const reading = useRef(0);
  const toastTimer = useRef(0);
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
    remindable: Number(d.remindable) || 0,
  });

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
  /* while «ذكّر الكل» runs: the sums, and the carts already shown that are on the first page, read again in place. The
     list is not replaced, so the pages loaded with "Show more" (and one loading now) stay; it is read once in full at
     the run's end */
  const refreshShown = useCallback(async (rg: number) => {
    const n = reading.current;
    const res = await merchantCall(`/api/abandoned-carts?range=${rg}`, "GET");
    if (n !== reading.current || res?.status !== 200 || res.data.result !== "ok" || !Array.isArray(res.data.carts)) return;
    const fresh = new Map((res.data.carts as Cart[]).map((x) => [x.id, x]));
    setCarts((list) => (list ? list.map((x) => fresh.get(x.id) ?? x) : list));
    setStats(statsOf(res.data));
    setNow(Date.now());
  }, []);
  useEffect(() => {
    if (live) void read(range);
  }, [live, range, read]);

  /* the tour's sample carts for the period picked, with the reminders acted out on them */
  const samples: Cart[] = useMemo(() => {
    if (!tour || !now) return [];
    const names = tourNames.length ? m.names.map((n, i) => tourNames[i] ?? n) : m.names;
    return SAMPLE_CARTS.map((b, i) => {
      const lines = b.p.map(([k, q]) => ({ name: SAMPLE_PRODUCTS[k][ar ? 0 : 1], qty: q, image: "" }));
      const reminders = b.sent + (sampleSent[String(i)] ?? 0);
      const at = new Date(now - b.h * 3_600_000).toISOString();
      return {
        id: String(i), name: names[i] ?? "", contact: "", channel: "email" as const,
        items: lines.reduce((a, x) => a + x.qty, 0), products: lines.map((x) => x.name), lines, city: b.c[ar ? 0 : 1],
        total: b.p.reduce((a, [k, q]) => a + SAMPLE_PRODUCTS[k][2] * q, 0),
        createdAt: at, updatedAt: at, reminders, remindedAt: null, nextAt: null, canRemind: true, recovered: false, order: null,
      };
    }).filter((_, i) => SAMPLE_CARTS[i].h <= RANGE_DAYS[range] * 24);
  }, [tour, now, tourNames, m.names, ar, sampleSent, range]);

  const all = tour ? samples : (carts ?? []);
  const hoursOf = (c: Cart) => (now ? Math.max(0, (now - new Date(c.updatedAt).getTime()) / 3_600_000) : 0);

  /* the dark card and the road: the server's sums for the whole period (the tour: its samples, a quarter came back) */
  const top: Stats = tour
    ? {
        count: all.length,
        open: all.length,
        openValue: all.reduce((a, c) => a + c.total, 0),
        recoveredCarts: Math.round(all.length * 0.25),
        reminded: all.filter((c) => c.reminders > 0).length,
        notReminded: all.filter((c) => !c.reminders).length,
        remindable: all.filter((c) => !c.reminders).length,
      }
    : stats;
  const rate = top.count ? Math.round((top.recoveredCarts / top.count) * 100) : 0;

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
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = all.filter((c) => {
      if (filter === "not" && c.reminders) return false;
      if (filter === "sent" && !c.reminders) return false;
      if (filter === "hot" && heatOf(hoursOf(c)) !== "hot") return false;
      if (!q) return true;
      /* a cart is found by its customer's name, email or mobile, or one of its products */
      return [c.name, c.contact, ...c.products].some((x) => x.toLowerCase().includes(q));
    });
    /* newest: the latest change first (as the server sends them); highest value: the biggest total first */
    return sort === "value" ? [...list].sort((a, b) => b.total - a.total) : [...list].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, query, filter, sort, now]);

  const say = (title: string, line?: string, ms = 3200) => {
    window.clearTimeout(toastTimer.current);
    setToast({ title, line });
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  };
  const pulse = (id: string) => {
    setStill(true);
    setFlash(id);
    window.setTimeout(() => setFlash((x) => (x === id ? null : x)), 900);
  };

  /* One cart's reminder. The tour acts it out on its samples (nothing is sent). A real cart is reminded by email through
     Bastah's server, which holds every limit (server/storeCarts.ts); the toast says sent only when an email really went
     out. WhatsApp is not built: a cart with only a mobile shows it as coming soon. */
  const remind = async (c: Cart) => {
    if (!canRemind) return;
    if (tour) {
      pushNotification("reminderSent", { name: c.name });
      setSampleSent((s) => ({ ...s, [c.id]: (s[c.id] ?? 0) + 1 }));
      pulse(c.id);
      return say(t.sentTitle, fill(t.sentLine, { name: c.name }));
    }
    if (!c.canRemind || sending || sendingAll) return;
    setSending(c.id);
    const res = await merchantCall(`/api/abandoned-carts/${encodeURIComponent(c.id)}/remind`, "POST");
    setSending(null);
    if (res?.status === 200 && res.data.result === "ok") {
      /* in development without email the server only writes the email to its console: no bell, it was not sent */
      const stub = res.data.stub === true;
      const nextAt = typeof res.data.nextAt === "string" ? res.data.nextAt : null;
      const first = !c.reminders;
      setCarts((list) => (list ?? []).map((x) => (x.id === c.id ? { ...x, reminders: Number(res.data.reminders) || x.reminders + 1, remindedAt: new Date().toISOString(), canRemind: false, nextAt } : x)));
      /* the first reminder moves the cart from "not reminded" to "reminded" on the dark card and the road */
      if (first) setStats((s) => ({ ...s, reminded: s.reminded + 1, notReminded: Math.max(0, s.notReminded - 1), remindable: Math.max(0, s.remindable - 1) }));
      pulse(c.id);
      if (stub) return say(t.stub, undefined, 6000);
      pushNotification("reminderSent", { name: nameOf(c) });
      return say(t.sentTitle, fill(t.sentLine, { name: nameOf(c) }));
    }
    const why = res ? String(res.data.result ?? "") : "offline";
    say(t.why[why] ?? t.why.offline, undefined, 4000);
    /* the cart changed since the list was read (an order, a reminder from another tab): the list is read again */
    if (["recovered", "max", "wait", "active", "none", "no-email"].includes(why)) void read(range);
  };

  /* «ذكّر الكل»: every cart of the period not reminded yet. The server sends them one by one, paced, through the same path
     as one cart's reminder, in the background (POST /api/abandoned-carts/remind-all answers at once): the page then asks
     every few seconds how far it got (GET), refreshes the carts shown each time, reads the list again once it is done,
     and says how many went out when the server says this page is the one to tell (`tell`: once per run, whichever tab
     or visit looks first). */
  const remindAll = async () => {
    if (!canRemindAll || sendingAll || sending) return;
    if (tour) {
      const ids = all.filter((c) => !c.reminders).map((c) => c.id);
      setSampleSent((s) => ({ ...s, ...Object.fromEntries(ids.map((id) => [id, (s[id] ?? 0) + 1])) }));
      setStill(true);
      return say(counted(t.allTitle, ids.length), t.allLine);
    }
    setSendingAll(true);
    const res = await merchantCall("/api/abandoned-carts/remind-all", "POST", { range });
    if (res?.status === 200 && (res.data.result === "started" || res.data.result === "running")) {
      const run = (res.data.run ?? {}) as Record<string, unknown>;
      setStill(true);
      /* sendingAll stays on: the watch below follows it to its end */
      if (res.data.result === "running") return say(t.allRunning, t.allGoing, 4000);
      return say(counted(t.allStarted, Number(run.queued) || 0), t.allGoing, 5000);
    }
    setSendingAll(false);
    say(t.why[res ? String(res.data.result ?? "") : "offline"] ?? t.why.offline, undefined, 4000);
  };
  /* how a «ذكّر الكل» ended (the server's run: sent, missed, why, stub) */
  const sayRun = (run: Record<string, unknown>) => {
    const sent = Number(run.sent) || 0;
    const missed = Number(run.missed) || 0;
    const why = t.why[String(run.why ?? "")] ?? t.why.failed;
    if (run.stub === true) return say(t.stub, undefined, 6000);
    /* nothing sent and nothing missed: it found no cart left to remind */
    if (!sent) return say(missed ? counted(t.missed, missed, { why }) : t.allDone, undefined, 5000);
    /* the bell's line ("A reminder was sent to 12 carts") is worded when drawn, in the bell's language: notifications.ts */
    pushNotification("remindAllSent", { n: String(sent) });
    return say(counted(t.allTitle, sent), missed ? counted(t.missed, missed, { why }) : t.allLine, missed ? 6000 : 3200);
  };
  const sayRunRef = useRef(sayRun);
  useEffect(() => {
    sayRunRef.current = sayRun;
  });
  /* a «ذكّر الكل» already going when the page opens (pressed in another tab, or before a reload): followed the same way.
     One that ended while no page was watching, and was never told, is told now (the server keeps the last one's end) */
  useEffect(() => {
    if (!live) return;
    void merchantCall("/api/abandoned-carts/remind-all", "GET").then((res) => {
      if (res?.status !== 200 || res.data.result !== "ok") return;
      const run = (res.data.run ?? {}) as Record<string, unknown>;
      if (run.running === true) setSendingAll(true);
      else if (res.data.tell === true) sayRunRef.current(run);
    });
  }, [live]);
  /* while one is going: every few seconds, how far it got, and the carts shown refreshed in place; at its end the list
     read again, and what happened said by the one page the server picks (tell). When the server has no run any more
     (it restarted meanwhile, so it doesn't know how it ended), the page stops quietly and just reads the list again */
  useEffect(() => {
    if (!live || !sendingAll) return;
    let stop = false;
    const id = window.setInterval(async () => {
      const res = await merchantCall("/api/abandoned-carts/remind-all", "GET");
      if (stop || res?.status !== 200 || res.data.result !== "ok") return;
      const run = (res.data.run ?? {}) as Record<string, unknown>;
      if (run.running === true) return void refreshShown(range);
      stop = true;
      window.clearInterval(id);
      setSendingAll(false);
      void read(range);
      if (res.data.tell === true) sayRunRef.current(run);
    }, 4_000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [live, sendingAll, range, read, refreshShown]);

  /* what a real cart's button says, and why it can't be pressed now */
  const actionOf = (c: Cart): { label: string; tip?: string; can: boolean } => {
    const label = c.reminders ? t.again : t.remind;
    if (tour) return { label, can: true };
    if (sending === c.id) return { label: t.sending, can: false };
    if (c.channel === "phone") return { label: t.whatsapp, tip: t.whatsappTip, can: false };
    if (c.reminders >= 3) return { label: t.maxed, tip: t.maxedTip, can: false };
    if (c.canRemind) return { label, can: !sendingAll };
    const min = c.nextAt && now ? Math.max(1, Math.ceil((new Date(c.nextAt).getTime() - now) / 60_000)) : 1;
    return { label: min < 60 ? counted(t.waitMin, min) : counted(t.waitHours, Math.ceil(min / 60)), tip: t.waitTip, can: false };
  };

  /* Download the carts shown, as the mock-up names its columns and the file */
  const exportCsv = () => {
    const lines = [t.cols.join(",")];
    for (const c of shown) {
      const who = c.name ? (c.contact ? `${c.name} (${c.contact})` : c.name) : c.contact;
      const row = [who, c.city, (c.lines.length ? c.lines : c.products.map((name) => ({ name, qty: 1 }))).map((x) => `${x.name} ×${x.qty}`).join(" / "), money(c.total), ago(hoursOf(c)), String(c.reminders)];
      /* a cell that starts like a formula (= + - @, tab, return) gets a ' first, so Excel shows it instead of running it:
         the names are typed by store visitors */
      lines.push(row.map((v) => `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`).join(","));
    }
    const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${t.file} ${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const R = 46;
  const L = 2 * Math.PI * R;
  const firstLoad = !tour && (!live || (loading && carts === null));
  const leftLine = top.open
    ? top.notReminded
      ? counted(t.leftSome, top.open, { k: counted(t.leftK, top.notReminded) })
      : counted(t.leftAll, top.open)
    : t.leftNone;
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
            <div className="cz-sk h-[230px]" />
            <div className="cz-sk h-[132px]" />
            <div className="cz-sk h-[420px]" />
          </div>
        ) : (
          <>
            {/* the money waiting in carts, and «remind all» */}
            <section className="cz-hero">
              <div className="cz-hl">
                <span className="cz-k">
                  <Ico d={P.cart} fill={P.wheels} size={16} />
                  {t.waiting}
                </span>
                <b className="cz-big">
                  <span dir="ltr">
                    <AnimatedNumber value={top.openValue} decimals={2} />
                  </span>{" "}
                  <small>{cur}</small>
                </b>
                <p>{leftLine}</p>
                <div className="cz-ha">
                  {top.notReminded > 0 ? (
                    canRemindAll &&
                    top.remindable > 0 && (
                      <button type="button" className="cz-hb cz-all" onClick={() => void remindAll()} disabled={sendingAll} aria-busy={sendingAll}>
                        <Ico d={P.send} size={16} />
                        {sendingAll ? t.sending : counted(t.remindAll, top.remindable)}
                      </button>
                    )
                  ) : (
                    <span className="cz-done">
                      <Ico d={P.check} size={16} />
                      {t.allDone}
                    </span>
                  )}
                  <a href="/marketing/reminders" className="cz-hb cz-ghost">
                    <Ico d={P.gear} size={16} />
                    {t.auto}
                  </a>
                </div>
              </div>
              <div className={`cz-ring${still ? " cz-still" : ""}`} role="img" aria-label={fill(t.ringLabel, { p: rate })}>
                <svg viewBox="0 0 120 120" aria-hidden>
                  <circle cx="60" cy="60" r={R} className="tr" />
                  <circle cx="60" cy="60" r={R} className="fg" style={{ strokeDasharray: L.toFixed(1), strokeDashoffset: L.toFixed(1), ["--cz-off" as string]: (L * (1 - rate / 100)).toFixed(1) }} />
                </svg>
                <div aria-hidden>
                  <b dir="ltr">{rate}%</b>
                  <small>{t.cameBack}</small>
                </div>
              </div>
            </section>

            {/* the road a cart takes: left, reminded, came back */}
            <section className={`cz-road${still ? " cz-still" : ""}`} aria-label={t.road}>
              <div className="cz-line">
                <span />
              </div>
              {[top.count, top.reminded, top.recoveredCarts].map((n, i) => (
                <div key={i} className={`cz-st cz-${"abc"[i]}`}>
                  <i>{n}</i>
                  <b>{t.steps[i][0]}</b>
                  <small>{t.steps[i][1]}</small>
                </div>
              ))}
            </section>

            {/* the tools, then the carts */}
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
                <button type="button" className="cz-exp" onClick={exportCsv} disabled={shown.length === 0}>
                  <TT d={P.down} tint={P.downTray} size={20} />
                  {t.export}
                </button>
              </div>

              {!tour && failed ? (
                <div className="cz-empty">
                  <p>{t.loadFail}</p>
                  <button type="button" className="cz-exp mt-2" onClick={() => void read(range)}>{t.retry}</button>
                </div>
              ) : all.length === 0 ? (
                <div className="cz-empty">
                  <TT d={P.cart} tint={P.cartBody} fill={P.wheels} size={48} />
                  <b>{t.empty}</b>
                  <p>{t.emptyHint}</p>
                </div>
              ) : shown.length === 0 ? (
                <p className="cz-none">{t.noMatch}</p>
              ) : (
                <div className="cz-grid">
                  {shown.map((c, i) => {
                    const h = hoursOf(c);
                    const heat = heatOf(h);
                    const [heatName, heatTip] = t.heat[heat];
                    const pics = c.lines.length ? c.lines : c.products.map((name) => ({ name, qty: 1, image: "" }));
                    const extra = pics.length > 3 ? pics.length - 3 : 0;
                    const act = actionOf(c);
                    const name = nameOf(c);
                    return (
                      <article key={c.id} className={`cz-card${flash === c.id ? " cz-flash" : ""}`} style={{ animationDelay: `${Math.min(i * 0.05, 0.4)}s` }}>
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
                            canRemind && (
                              <button type="button" className={`cz-rm${c.reminders ? " again" : ""}`} onClick={() => void remind(c)} disabled={!act.can} title={act.tip}>
                                {c.reminders ? <TT d={P.bell} tint={P.bellBody} size={20} /> : <Ico d={P.bell} size={15} />}
                                {act.label}
                              </button>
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
          </>
        )}
      </main>

      {/* PARITY: use the shared toast (a title, a line and the envelope) */}
      <div aria-live="polite" role="status">
        {toast && (
          <div className="cz cz-toast">
            <span aria-hidden>
              <Ico d={P.mail} size={18} />
            </span>
            <div>
              <b>{toast.title}</b>
              {toast.line && <small>{toast.line}</small>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
