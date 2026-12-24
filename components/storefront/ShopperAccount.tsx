"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { sendChange, type SendOptions } from "../sendChange";
import { useBoxErrors, useSaid, useSending } from "../useSending";
import { isOrderStatus, statusWord, type OrderStatus, payWord } from "../orderWords";
import { DatePicker } from "../dash/DatePicker";
import { secondsText } from "../arCount";
import { codeDigits } from "../digits";
import { feeOpenWords } from "../feeOpen";
import { dateText } from "../jordanTime";
import { latestBirthday } from "../records";
import { jordanMobile, phoneError, typedPhone } from "../phone";
import { sessionOver } from "../signedOut";
import { payNote, storePayKey, usePublicSettings } from "../platformPublic";
import { PaymentMark } from "../PaymentMethodIcon";
import { lineName } from "../productWords";
import { colourName, inLang, KNOWN_CITIES } from "../safeOrder";
import type { NoticeWay } from "../orderNoticeRules";
import { RATING_TEXT_MAX, ratingAfter, type RatingForm } from "./ratingRules";
import { ReturnRequest, type ReturnPolicy } from "./ReturnRequest";
import { forgetWords, wordsOwner } from "./keptWords";
import { useStoreTone } from "./storeTone";
import { useWindowFocus } from "./useWindowFocus";
import { forgetCheckouts } from "./checkoutAttempt";
import { Jod } from "../Jod";
import { SHOPPER_NAME_MAX, EMAIL_MAX } from "../limits";

/* A shopper's account on Bastah stores (owner, 16 Dec 2026; the server side: server/shoppers.ts, app/api/shopper/*).
   One account across every Bastah store, by his mobile: made by his first order, signed in with his mobile and a 6-digit
   code sent to it. Drawn inside the store he is on, in that store's colours, fonts, corners and direction (its --sf-*
   variables: StorefrontTheme), so it fits every ready-made and designer-made theme.

   - AccountButton: the account icon of the store's header. Signed out it opens the sign-in; signed in, a small white
     drop-down card right under it: «الطلبات», «طلبات بانتظار الدفع», «حسابي», «الإعدادات», «تسجيل الخروج» (arrows move,
     Esc closes and gives the focus back to the icon, a click outside closes).
   - AccountView: the account's pages in place of the store's content (address ?account=<tab>, StorefrontTheme): the
     sign-in, his orders in every Bastah store, the ones waiting for his payment (with how to pay), «حسابي» and
     «الإعدادات». Everything comes from the server for the signed-in session only; nothing of it is kept in the browser. */

type Lang = "ar" | "en";
/* "returns": the return page (ReturnRequest.tsx), open without signing in too */
export type AccountTab = "signin" | "orders" | "pending" | "profile" | "settings" | "returns";
export const ACCOUNT_TABS: AccountTab[] = ["signin", "orders", "pending", "profile", "settings", "returns"];
/** The tab an address names (?account=<tab>), or null */
export const accountTabOf = (v: string | null | undefined): AccountTab | null => (ACCOUNT_TABS.includes(v as AccountTab) ? (v as AccountTab) : null);

/* ---------------- words (Arabic and English in step) ---------------- */

const W = {
  ar: {
    /* the owner's line, at the top of the sign-in and of the account */
    together: "بياناتك على متاجر بسطة موحَّدة ومحفوظة في حساب واحد لإدارتها بكل سهولة.",
    signIn: "تسجيل الدخول",
    phone: "رقم الجوال",
    phoneHint: "سنرسل لك رمزًا من 6 أرقام عبر واتساب.",
    sendCode: "أرسل الرمز",
    sending: "جارٍ الإرسال…",
    madeByOrder: "يُنشأ حسابك تلقائيًا مع أول طلب تطلبه برقم جوالك من أي متجر على بسطة.",
    codeTitle: "أدخل رمز التحقق",
    codeSent: "إذا كان لهذا الرقم طلبات على متاجر بسطة فقد أرسلنا رمزًا من 6 أرقام عبر واتساب إلى {phone}.",
    code: "الرمز",
    confirm: "تأكيد",
    checking: "جارٍ التحقق…",
    resendIn: "أرسل رمزًا جديدًا بعد {s}",
    resend: "أرسل رمزًا جديدًا",
    changeNumber: "تغيير الرقم",
    wrong: "الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا إذا لزم.",
    codeShort: "اكتب الرمز المكوّن من 6 أرقام.",
    slow: "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
    off: "تسجيل الدخول بالرمز غير متاح الآن. حاول لاحقًا.",
    net: "تعذّر الاتصال. تأكد من اتصالك وحاول مرة أخرى.",
    orders: "الطلبات",
    pending: "طلبات بانتظار الدفع",
    account: "حسابي",
    settings: "الإعدادات",
    signOut: "تسجيل الخروج",
    signingOut: "جارٍ تسجيل الخروج…",
    signOutFailed: "تعذّر تسجيل الخروج. تحقق من اتصالك وحاول مرة أخرى.",
    menu: "قائمة الحساب",
    /* another shopper signed in from another tab of this browser while this page was open */
    switched: "تغيّر الحساب المسجَّل في هذا المتصفح، وهذه الصفحة تعرض الآن الحساب المسجَّل حاليًا. أي تغيير لم تحفظه من قبل لم يُحفظ.",
    /* his session ended while this page was open (signed out from another tab, or it ran out) */
    ended: "انتهى تسجيل دخولك في هذا المتصفح. سجّل الدخول من جديد للمتابعة. أي تغيير لم تحفظه من قبل لم يُحفظ.",
    all: "الكل",
    number: "رقم الطلب",
    store: "المتجر",
    status: "حالة الطلب",
    total: "المجموع",
    date: "تاريخ الطلب",
    noOrders: "لا توجد طلبات بعد",
    noOrdersHint: "ستظهر هنا طلباتك من كل متاجر بسطة.",
    noPending: "لا توجد طلبات بانتظار الدفع",
    noPendingHint: "عندما يكون لديك طلب لم تدفعه بعد يظهر هنا مع طريقة الدفع.",
    loading: "جارٍ التحميل…",
    loadFailed: "تعذّر تحميل طلباتك.",
    retry: "حاول مرة أخرى",
    details: "تفاصيل الطلب",
    items: "المنتجات",
    qty: "الكمية",
    size: "المقاس",
    colour: "اللون",
    subtotal: "المجموع الفرعي",
    discount: "الخصم",
    delivery: "رسوم التوصيل",
    free: "مجاني",
    feeByStore: feeOpenWords.ar.byStore,
    beforeDelivery: feeOpenWords.ar.totalBefore,
    grand: "الإجمالي",
    payWith: "طريقة الدفع",
    paid: "مدفوع",
    awaiting: "بانتظار الدفع",
    deliverTo: "توصيل إلى {city}",
    deliverHome: "توصيل",
    pickup: "استلام من المتجر",
    visit: "زيارة المتجر",
    howToPay: "طريقة الدفع",
    cliqHow: "سيرسل لك المتجر اسم كليك الخاص به للدفع.",
    cardHow: "سيتواصل معك المتجر لإتمام الدفع بالبطاقة.",
    firstName: "الاسم الأول",
    lastName: "الاسم الأخير",
    phoneNote: "رقم جوالك هو طريقة دخولك إلى حسابك، وتغييره سيتوفر لاحقًا.",
    email: "البريد الإلكتروني",
    birthday: "تاريخ الميلاد",
    gender: "الجنس",
    male: "ذكر",
    female: "أنثى",
    save: "حفظ",
    saving: "جارٍ الحفظ…",
    saved: "تم الحفظ",
    errFirst: "اكتب اسمك الأول (حرفان على الأقل).",
    errEmail: "أدخل بريدًا إلكترونيًا صحيحًا.",
    errBirthday: "اختر تاريخ ميلاد صحيحًا.",
    errSave: "تعذّر الحفظ. حاول مرة أخرى.",
    promo: "الرسائل الترويجية",
    promoText: "اختر ما إذا كنت ترغب في استلام الرسائل الترويجية من متاجر بسطة.",
    remove: "حذف الحساب",
    removeText: "سيُحذف حسابك وبياناتك الشخصية نهائيًا. تبقى طلباتك لدى المتاجر التي اشتريت منها، ولن تظهر في أي حساب بعد الآن.",
    removeAsk: "حذف حسابك؟",
    removeSure: "لا يمكن التراجع عن ذلك.",
    removeYes: "نعم، احذف حسابي",
    cancel: "إلغاء",
    removing: "جارٍ الحذف…",
    hello: "أهلًا {name}",
    rate: "قيّم طلبك",
    rateHint: "كيف كانت تجربتك مع هذا المتجر؟",
    rateStars: "{n} من 5",
    rateText: "اكتب رأيك (اختياري)",
    rateShow: "اعرض تقييمي في صفحة المتجر",
    rateShowHint: "يظهر باسمك الأول ومدينتك فقط، ولا يظهر التقييم الذي ليس فيه كلمات.",
    rateSend: "أرسل التقييم",
    rateUpdate: "حدّث التقييم",
    rateSending: "جارٍ الإرسال…",
    rateSent: "شكرًا، وصل تقييمك.",
    rateNoStars: "اختر عدد النجوم أولًا.",
    rateFailed: "تعذّر إرسال التقييم. حاول مرة أخرى.",
    /* {done}: the finished order's status as this order shows it («تم التوصيل», or «مكتمل» when nobody delivered it) */
    rateNotNow: "هذا الطلب لم يعد «{done}»، فلا يظهر تقييمك في صفحة المتجر. يمكنك إخفاؤه أو حذفه في أي وقت.",
    rateKept: "هذا الطلب لم يعد «{done}»، فبقيت نجومك وكلماتك كما كانت.",
    rateClosed: "هذا الطلب لم يعد «{done}»، فلا يمكن تقييمه الآن.",
    rateDelete: "احذف تقييمي",
    rateDeleteFailed: "تعذّر حذف التقييم. حاول مرة أخرى.",
    /* the code for his next order this delivered order gave him (server/nextOrderCodes.ts) */
    nextCode: "كود خصم لطلبك القادم من هذا المتجر:",
    nextCodeUntil: "صالح حتى {date}، لك وحدك ولمرة واحدة.",
  },
  en: {
    together: "Your details across Bastah stores are kept together in one account, easy to manage.",
    signIn: "Sign in",
    phone: "Mobile number",
    phoneHint: "We'll send you a 6-digit code on WhatsApp.",
    sendCode: "Send the code",
    sending: "Sending…",
    madeByOrder: "Your account is made automatically with your first order from any Bastah store using your mobile number.",
    codeTitle: "Enter the code",
    codeSent: "If this number has orders on Bastah stores, we sent a 6-digit code on WhatsApp to {phone}.",
    code: "Code",
    confirm: "Confirm",
    checking: "Checking…",
    resendIn: "Send a new code in {s}",
    resend: "Send a new code",
    changeNumber: "Change the number",
    wrong: "The code is wrong or has expired. Ask for a new one if needed.",
    codeShort: "Type the 6-digit code.",
    slow: "Too many tries. Wait a little and try again.",
    off: "Signing in with a code isn't available right now. Please try later.",
    net: "Couldn't connect. Check your connection and try again.",
    orders: "Orders",
    pending: "Awaiting payment",
    account: "My account",
    settings: "Settings",
    signOut: "Sign out",
    signingOut: "Signing out…",
    signOutFailed: "Couldn't sign out. Check your connection and try again.",
    menu: "Account menu",
    switched: "The account signed in on this browser changed, and this page now shows the account signed in now. Any change you hadn't saved was not kept.",
    ended: "You're signed out on this browser. Sign in again to go on. Any change you hadn't saved was not kept.",
    all: "All",
    number: "Order no.",
    store: "Store",
    status: "Status",
    total: "Total",
    date: "Order date",
    noOrders: "No orders yet",
    noOrdersHint: "Your orders from every Bastah store show here.",
    noPending: "No orders awaiting payment",
    noPendingHint: "An order you still need to pay for shows here, with how to pay.",
    loading: "Loading…",
    loadFailed: "Your orders couldn't be loaded.",
    retry: "Try again",
    details: "Order details",
    items: "Products",
    qty: "Qty",
    size: "Size",
    colour: "Colour",
    subtotal: "Subtotal",
    discount: "Discount",
    delivery: "Delivery fee",
    free: "Free",
    feeByStore: feeOpenWords.en.byStore,
    beforeDelivery: feeOpenWords.en.totalBefore,
    grand: "Total",
    payWith: "Payment",
    paid: "Paid",
    awaiting: "Awaiting payment",
    deliverTo: "Delivery to {city}",
    deliverHome: "Delivery",
    pickup: "Pickup from the store",
    visit: "Visit the store",
    howToPay: "How to pay",
    cliqHow: "The store will send you its CliQ alias to pay.",
    cardHow: "The store will contact you to complete the card payment.",
    firstName: "First name",
    lastName: "Last name",
    phoneNote: "Your mobile number is how you sign in. Changing it will come later.",
    email: "Email",
    birthday: "Birthday",
    gender: "Gender",
    male: "Male",
    female: "Female",
    save: "Save",
    saving: "Saving…",
    saved: "Saved",
    errFirst: "Enter your first name (at least 2 letters).",
    errEmail: "Enter a valid email.",
    errBirthday: "Pick a valid birthday.",
    errSave: "Couldn't save. Please try again.",
    promo: "Promotional messages",
    promoText: "Choose whether Bastah stores may send you promotional messages.",
    remove: "Delete account",
    removeText: "Your account and personal details will be deleted for good. Your orders stay with the stores you bought from and won't show in any account again.",
    removeAsk: "Delete your account?",
    removeSure: "This can't be undone.",
    removeYes: "Yes, delete my account",
    cancel: "Cancel",
    removing: "Deleting…",
    hello: "Hello {name}",
    rate: "Rate your order",
    rateHint: "How was your experience with this store?",
    rateStars: "{n} of 5",
    rateText: "Write what you think (optional)",
    rateShow: "Show my rating on the store's page",
    rateShowHint: "It shows with your first name and city only. A rating with no words is not shown.",
    rateSend: "Send the rating",
    rateUpdate: "Update the rating",
    rateSending: "Sending…",
    rateSent: "Thank you, your rating was sent.",
    rateNoStars: "Choose the number of stars first.",
    rateFailed: "Your rating couldn't be sent. Please try again.",
    rateNotNow: "This order is no longer marked {done}, so your rating doesn't show on the store's page. You can hide it or delete it at any time.",
    /* he changed his stars or words while the page still showed the order as delivered: the store kept the old ones */
    rateKept: "This order is no longer marked {done}, so your stars and words stay as they were.",
    /* he was rating an order that stopped being delivered before any rating of his was kept: where the form was */
    rateClosed: "This order is no longer marked {done}, so it can't be rated now.",
    rateDelete: "Delete my rating",
    rateDeleteFailed: "Your rating couldn't be deleted. Please try again.",
    nextCode: "A discount code for your next order at this store:",
    nextCodeUntil: "Valid until {date}, for you only, once.",
  },
};

/* ---------------- who is signed in (one answer for the whole page) ---------------- */

/* `account`: the signed-in account's tag (server/shoppers.ts shopperTag). `switched`: another account took the place of the
   one this page was showing (signed in from another tab), said once above the account's pages. `turn` goes up whenever the
   account signed in is not the one before it, so nothing opened for one person stays for the next. `ends` goes up when his
   session is over without his signing out here (from another tab, or it ran out). */
export type Me = { status: "unknown" | "out" | "in"; name: string; account: string; switched: boolean; turn: number; last: string; ends: number };
export const NOBODY: Me = { status: "unknown", name: "", account: "", switched: false, turn: 0, last: "", ends: 0 };
/** Who is signed in after the server's answer (`here`: he signed out, or deleted his account, on this page) */
export function meAfter(was: Me, j: { signedIn?: boolean; name?: unknown; account?: unknown } | null, here = false): Me {
  if (!j?.signedIn) return { ...was, status: "out", name: "", account: "", switched: false, ends: was.ends + (was.status === "in" && !here ? 1 : 0) };
  const account = typeof j.account === "string" ? j.account : "";
  const other = was.last !== "" && was.last !== account;
  return { status: "in", name: typeof j.name === "string" ? j.name : "", account, switched: was.status === "in" && (other || was.switched), turn: was.turn + (other ? 1 : 0), last: account, ends: was.ends };
}
let me: Me = NOBODY;
const SERVER_ME: Me = NOBODY;
const listeners = new Set<() => void>();
const setMe = (v: Me) => {
  me = v;
  listeners.forEach((f) => f());
};
/* he signed out or deleted his account here: an answer asked for before that is an old one */
let outs = 0;
const setOut = () => {
  outs++;
  setMe(meAfter(me, null, true));
  forgetWords();
};
let asking: Promise<void> | null = null;
/** Asks the server again whether this browser is signed in (after signing in or out, or a page that found it signed out) */
/** `ended`: the server just answered 401 (his session is gone), so a busy answer here still leaves him signed out */
export function refreshShopper(ended = false): Promise<void> {
  const at = outs;
  asking ??= fetch("/api/shopper/me", { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } })
    /* a busy or failing answer (429, 500) is no answer: the state stays as it was, as when offline */
    .then((r) => (r.ok ? (r.json() as Promise<{ signedIn?: boolean; name?: unknown; account?: unknown }>) : Promise.reject(new Error(String(r.status)))))
    .then((j) => {
      if (at !== outs) return;
      setMe(meAfter(me, j));
      /* the words kept in this tab are only for who wrote them (keptWords.ts) */
      if (me.status === "out" || me.account) wordsOwner(me.account);
    })
    .catch(() => {
      if (ended || me.status === "unknown") setMe(meAfter(me, null));
      if (ended) wordsOwner("");
    })
    .finally(() => {
      asking = null;
    });
  return asking;
}
export function useShopper(enabled: boolean): Me {
  const v = useSyncExternalStore(
    (f) => (listeners.add(f), () => void listeners.delete(f)),
    () => me,
    () => SERVER_ME,
  );
  useEffect(() => {
    if (!enabled) return;
    if (me.status === "unknown") void refreshShopper();
    /* back on this tab: another shopper may have signed in from another one meanwhile */
    const back = () => {
      if (document.visibilityState === "visible" && me.status === "in") void refreshShopper();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [enabled]);
  return v;
}
/* What the server just gave is another account's than this page shows: who is signed in is asked again, and the pages then
   open again for that person. False: it is this page's account. */
async function notThisAccount(account: unknown): Promise<boolean> {
  if ((typeof account === "string" ? account : "") === me.account) return false;
  await refreshShopper();
  return true;
}

/* `status` 0: no answer came */
async function post(url: string, body: unknown, o?: SendOptions): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const r = await sendChange(url, "POST", body, o);
  return { status: r.status, json: r.data as Record<string, unknown> | null };
}
/** Signs out, and answers whether he is: only the server ends his session (its cookie can't be read or removed here).
    Once he is, what he typed at checkout goes from this browser too.
    An answer lost on the way, or refused: the server is asked whether he is still signed in. */
export async function signOutNow(): Promise<boolean> {
  const r = await post("/api/shopper/logout", {}, /* each sign-out is one of its own */ { fresh: true });
  if (sessionOver(r)) setOut();
  else await refreshShopper();
  const out = me.status === "out";
  if (out) forgetCheckouts();
  return out;
}
/* «تسجيل الخروج» where it is pressed: `done` runs only once he is signed out (and what he pressed is still there) */
function useSignOut(done: () => void) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const run = async (): Promise<boolean> => {
    if (state === "busy") return false;
    setState("busy");
    const out = await signOutNow();
    if (!here.current) return out;
    setState(out ? "idle" : "failed");
    if (out) done();
    return out;
  };
  const forget = useCallback(() => setState((s) => (s === "failed" ? "idle" : s)), []);
  return { state, run, forget };
}

/* ---------------- icons (thin outlines in the words' colour) ---------------- */

const svg = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", "aria-hidden": true };
const I = {
  orders: <svg {...svg} className="h-[18px] w-[18px]"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></svg>,
  pending: <svg {...svg} className="h-[18px] w-[18px]"><path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.4-1.1L20 8H6.2" /><circle cx="9.5" cy="19.5" r="1.2" /><circle cx="17" cy="19.5" r="1.2" /></svg>,
  account: <svg {...svg} className="h-[18px] w-[18px]"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.2 18.4a6.5 6.5 0 0 1 11.6 0" /></svg>,
  settings: <svg {...svg} className="h-[18px] w-[18px]"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></svg>,
  signOut: <svg {...svg} className="h-[18px] w-[18px] rtl:-scale-x-100"><path d="M14 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 8 6 12l4 4M6 12h10" /></svg>,
  user: <svg {...svg} className="h-5 w-5"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>,
  megaphone: <svg {...svg} className="h-5 w-5"><path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1Z" /><path d="M16 9a3.5 3.5 0 0 1 0 6M18.5 6.5a7 7 0 0 1 0 11" /></svg>,
  userX: <svg {...svg} className="h-5 w-5"><circle cx="10" cy="8" r="4" /><path d="M3 21a7 7 0 0 1 12.5-4.3M17 15l4 4M21 15l-4 4" /></svg>,
  chevron: <svg {...svg} className="h-4 w-4 rtl:-scale-x-100"><path d="m9 6 6 6-6 6" /></svg>,
  clock: <svg {...svg} className="h-4 w-4"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>,
  shield: <svg {...svg} className="h-5 w-5"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>,
};

const MENU: { tab: Exclude<AccountTab, "signin" | "returns">; icon: ReactNode }[] = [
  { tab: "orders", icon: I.orders },
  { tab: "pending", icon: I.pending },
  { tab: "profile", icon: I.account },
  { tab: "settings", icon: I.settings },
];
const tabWord = (t: Exclude<AccountTab, "signin" | "returns">, w: (typeof W)["ar"]) => (t === "orders" ? w.orders : t === "pending" ? w.pending : t === "profile" ? w.account : w.settings);
/* the soft tint of a hovered or chosen row: the store's own colour, faint on white */
const TINT = "color-mix(in srgb, var(--sf-primary) 10%, white)";
const RED = "#c0262d"; /* sign-out and delete: the error red (not a store colour), readable on white */

/* ---------------- the header's account icon and its menu ---------------- */

/** The account icon of the store's header, drawn like the buttons beside it (`className`, `style`). `word`: a text
    header shows the word «حسابي» instead of the icon. */
/** The account button as the live store draws it, for the designer's preview (which has no shoppers): the same look in the
    same place, so what he designs matches his store; pressing it does nothing there */
export function AccountButtonLook({ lang, className, style, word = false }: { lang: Lang; className: string; style?: CSSProperties; word?: boolean }) {
  return (
    <span aria-hidden data-account-button="" className={`${className} pointer-events-none`} style={style}>
      {word ? W[lang].account : I.user}
    </span>
  );
}

export function AccountButton({ lang, className, style, word = false, onOpen, onSignOut }: { lang: Lang; className: string; style?: CSSProperties; word?: boolean; onOpen: (tab: AccountTab) => void; /* signed out from the menu: the account's pages, if open, give way to the store */ onSignOut: () => void }) {
  const w = W[lang];
  const who = useShopper(true);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const menuId = useId();
  /* which edge the card hangs from: under the icon, toward the page's middle (so it never runs off the screen) */
  const [side, setSide] = useState<"left" | "right">("right");
  const { state: leaving, run: signOut, forget } = useSignOut(onSignOut);
  const close = useCallback((focusBack: boolean) => {
    setOpen(false);
    forget();
    if (focusBack) btn.current?.focus({ preventScroll: true });
  }, [forget]);
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    setSide(r.left + r.width / 2 > window.innerWidth / 2 ? "right" : "left");
    list.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [open, close]);
  const keys = (e: React.KeyboardEvent) => {
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
      items[next]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (e.key === "Tab") close(false);
  };
  const go = (tab: AccountTab) => {
    close(false);
    onOpen(tab);
  };
  const signedIn = who.status === "in";
  const label = signedIn ? w.menu : w.signIn;
  return (
    <div ref={box} className="relative shrink-0">
      <button
        ref={btn}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!signedIn) return onOpen("signin");
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (signedIn && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-label={word ? undefined : label}
        aria-haspopup={signedIn ? "menu" : undefined}
        aria-expanded={signedIn ? open : undefined}
        aria-controls={open ? menuId : undefined}
        data-account-button=""
        className={className}
        style={style}
      >
        {word ? w.account : I.user}
      </button>
      {open && (
        <div
          ref={list}
          id={menuId}
          role="menu"
          aria-label={w.menu}
          onKeyDown={keys}
          className="absolute top-full z-50 mt-2 w-64 overflow-hidden bg-white py-2 text-[var(--sf-text)] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.22),0_2px_6px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.06]"
          style={{ [side]: 0, borderRadius: "min(var(--sf-r2), 16px)" } as CSSProperties}
        >
          {who.name && <p className="flex whitespace-pre px-4 pb-2 pt-1 text-xs font-semibold opacity-60">{hello(w.hello, who.name)}</p>}
          {MENU.map((m) => (
            <MenuRow key={m.tab} icon={m.icon} text={tabWord(m.tab, w)} onClick={() => go(m.tab)} />
          ))}
          <div aria-hidden className="mx-4 my-1 h-px bg-black/[0.06]" />
          <MenuRow
            icon={I.signOut}
            text={leaving === "busy" ? w.signingOut : w.signOut}
            red
            busy={leaving === "busy"}
            /* the menu closes once he is signed out; still signed in, it says so (open again if he closed it meanwhile) */
            onClick={() => void signOut().then((out) => (out ? close(!!list.current) : setOpen(true)))}
          />
          {leaving === "failed" && <p role="alert" className="px-4 pb-2 pt-1 text-xs font-semibold" style={{ color: RED }}>{w.signOutFailed}</p>}
        </div>
      )}
    </div>
  );
}

function MenuRow({ icon, text, onClick, red = false, busy = false }: { icon: ReactNode; text: string; onClick: () => void; red?: boolean; busy?: boolean }) {
  const [hot, setHot] = useState(false);
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-disabled={busy || undefined}
      onClick={() => !busy && onClick()}
      onMouseEnter={() => setHot(true)}
      onMouseLeave={() => setHot(false)}
      onFocus={() => setHot(true)}
      onBlur={() => setHot(false)}
      className="flex w-full items-center gap-3 px-4 py-2.5 text-start text-sm font-medium outline-none transition-colors"
      style={{ background: hot ? TINT : undefined, color: red ? RED : undefined }}
    >
      <span className={red ? "" : "opacity-60"}>{icon}</span>
      <span>{text}</span>
    </button>
  );
}

/* ---------------- the account's pages ---------------- */

type Order = {
  key: string;
  number: number;
  store: { name: string; slug: string };
  created: number;
  status: OrderStatus;
  items: { name: string; qty: number; price: number; size?: string; colour?: { ar: string; en: string }; image?: string }[];
  subtotal: number;
  discount: number;
  delivery: number;
  total: number;
  fulfil: "delivery" | "pickup";
  /* nothing in it is delivered; the delivery fee the store still confirms (server/shoppers.ts) */
  noShip?: true;
  feeOpen?: true;
  city: string;
  pay: "cliq" | "cash" | "card";
  paid: boolean;
  awaitingPayment: boolean;
  /* his rating of it, when he gave one (rated once it was delivered: RateOrder) */
  rating?: { stars: number; text: string; show: boolean };
  /* the code for his next order at this store it gave him once delivered, and its last day (YYYY-MM-DD): only while it
     can be used (server/shoppers.ts) */
  nextCode?: { code: string; ends: string };
};
type Rating = NonNullable<Order["rating"]>;
/* the rating as the server saved it (null: none) and the order's status now, when the answer said it */
type Rated = (r: Rating | null, status?: Order["status"]) => void;

/* how it reaches him, for its status and payment words (components/orderWords.ts) */
const wayOf = (o: Order): NoticeWay => (o.noShip ? "none" : o.fulfil);
const payNameOf = (o: Order, lang: Lang) => payWord(o.pay, wayOf(o), lang);
/* a line about an order no longer finished, with the finished status as this order names it */
const doneIn = (line: string, o: Order, lang: Lang) => {
  const done = statusWord("delivered", wayOf(o), lang);
  return line.replace("{done}", lang === "en" ? done.toLowerCase() : done);
};

const card = "bg-white ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)]";
const cardRadius: CSSProperties = { borderRadius: "min(var(--sf-r2), 18px)" };
const field = "h-12 w-full border border-black/20 bg-white px-4 text-[15px] text-[var(--sf-text)] outline-none transition focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--sf-primary)_30%,transparent)] disabled:bg-black/[0.03] disabled:text-sf-text/60";
const fieldRadius: CSSProperties = { borderRadius: "var(--sf-ri)" };
const primaryBtn = "inline-flex h-12 items-center justify-center gap-2 px-6 text-[15px] font-bold transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60";
const primaryStyle: CSSProperties = { background: "var(--sf-primary)", color: "var(--sf-on)", borderRadius: "var(--sf-pill)" };

/** The account's pages, in place of the store's content. `tab`: the page of the address; `onTab` opens another (a new
    address); `onClose` goes back to the store. `prices`: the language the store writes its amounts in. */
export function AccountView({ tab, lang, prices, compact, slug, policy, onTab, onClose }: { tab: AccountTab; lang: Lang; prices: Lang; compact: boolean; /** this store, and its return policy: the return page */ slug: string; policy: ReturnPolicy; onTab: (t: AccountTab) => void; onClose: () => void }) {
  const w = W[lang];
  const who = useShopper(true);
  /* signed out (or the session ended): every page but the sign-in shows the sign-in, and goes on to that page after */
  const shown: AccountTab = who.status === "in" ? (tab === "signin" ? "orders" : tab) : "signin";
  const after = tab === "signin" ? "orders" : tab;
  const top = useRef<HTMLDivElement>(null);
  const { state: leaving, run: signOut } = useSignOut(onClose);
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, [shown]);
  /* another account took his place, or he was signed out, while this page was open (he may be far down it, on a phone):
     back to the top, on the line that says so. What he had typed is gone with his page, never in the next one's form. */
  const note = useRef<HTMLParagraphElement>(null);
  const [at] = useState({ turn: who.turn, ends: who.ends });
  const ended = who.status === "out" && who.ends !== at.ends;
  useEffect(() => {
    if (who.turn === at.turn && who.ends === at.ends) return;
    top.current?.scrollIntoView({ block: "start" });
    note.current?.focus({ preventScroll: true });
  }, [who.turn, who.ends, at]);
  const notice = (text: string) => <p ref={note} tabIndex={-1} role="alert" className="mx-auto mb-6 px-4 py-3 text-sm font-semibold leading-relaxed outline-none ring-1 ring-black/15" style={{ borderRadius: "var(--sf-ri)" }}>{text}</p>;

  if (tab === "returns")
    return (
      <div ref={top} className={`${compact ? "px-4 py-8" : "px-8 py-12"} scroll-mt-[calc(var(--sf-head,0px)+1rem)]`}>
        {who.switched && <div className="mx-auto max-w-2xl">{notice(w.switched)}</div>}
        {/* (an order opened by one account's sign-in never stays for the next; signed out, the form stays his own order's,
            and sending it asks for a new code: ReturnRequest onLost) */}
        <ReturnRequest key={who.turn} slug={slug} lang={lang} prices={prices} compact={compact} policy={policy} onClose={onClose} />
      </div>
    );
  if (who.status === "unknown") return <div ref={top} className={`${compact ? "px-4 py-16" : "px-8 py-24"} text-center text-sm opacity-60`} role="status">{w.loading}</div>;
  return (
    <div ref={top} className={`${compact ? "px-4 py-8" : "px-8 py-12"} scroll-mt-[calc(var(--sf-head,0px)+1rem)]`}>
      {shown === "signin" ? (
        <>
          {ended && <div className="mx-auto max-w-md">{notice(w.ended)}</div>}
          <SignIn lang={lang} onDone={() => onTab(after)} onClose={onClose} />
        </>
      ) : (
        <div className={compact ? "" : "grid grid-cols-[240px_minmax(0,1fr)] items-start gap-8"}>
          <nav aria-label={w.menu} className={compact ? `-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]` : `${card} sticky top-[calc(var(--sf-head,0px)+1.5rem)] p-2`} style={compact ? undefined : cardRadius}>
            {!compact && who.name && <p className="flex whitespace-pre px-3 pb-2 pt-2 text-sm font-bold" style={{ fontFamily: "var(--sf-heading)" }}>{hello(w.hello, who.name)}</p>}
            {MENU.map((m) => {
              const on = m.tab === shown;
              return (
                <button
                  key={m.tab}
                  type="button"
                  aria-current={on ? "page" : undefined}
                  onClick={() => {
                    if (who.switched) setMe({ ...me, switched: false });
                    onTab(m.tab);
                  }}
                  className={compact ? `shrink-0 whitespace-nowrap px-4 py-2 text-sm font-semibold ring-1 ring-black/10` : `flex w-full items-center gap-3 px-3 py-2.5 text-start text-sm font-medium transition-colors hover:bg-[color-mix(in_srgb,var(--sf-primary)_8%,white)]`}
                  style={{ borderRadius: compact ? "var(--sf-pill)" : "var(--sf-ri)", ...(on ? { background: compact ? "var(--sf-text)" : TINT, color: compact ? "var(--sf-bg)" : undefined, fontWeight: 700 } : { background: compact ? "white" : undefined }) }}
                >
                  {!compact && <span className="opacity-60">{m.icon}</span>}
                  {tabWord(m.tab, w)}
                </button>
              );
            })}
            {!compact && (
              <>
                <div aria-hidden className="mx-3 my-1 h-px bg-black/[0.06]" />
                <button type="button" disabled={leaving === "busy"} onClick={() => void signOut()} className="flex w-full items-center gap-3 px-3 py-2.5 text-start text-sm font-medium transition-colors hover:bg-black/[0.03] disabled:opacity-60" style={{ color: RED, borderRadius: "var(--sf-ri)" }}>
                  {I.signOut}
                  {leaving === "busy" ? w.signingOut : w.signOut}
                </button>
                {leaving === "failed" && <p role="alert" className="px-3 pb-2 pt-1 text-xs font-semibold" style={{ color: RED }}>{w.signOutFailed}</p>}
              </>
            )}
          </nav>
          <div className="min-w-0">
            <Together lang={lang} />
            {who.switched && notice(w.switched)}
            {/* each page is one account's: another one signed in opens it again, so nothing typed or shown for one stays for the other */}
            {shown === "orders" || shown === "pending" ? (
              <OrdersPage key={who.account} lang={lang} prices={prices} pending={shown === "pending"} compact={compact} />
            ) : shown === "profile" ? (
              <ProfilePage key={who.account} lang={lang} />
            ) : (
              <SettingsPage key={who.account} lang={lang} onGone={onClose} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* the owner's line: one account across Bastah stores */
function Together({ lang }: { lang: Lang }) {
  return (
    <p className="mb-6 flex items-start gap-3 px-4 py-3 text-sm leading-relaxed" style={{ background: TINT, borderRadius: "var(--sf-ri)" }}>
      <span className="mt-0.5 shrink-0 text-[var(--sf-primarytext,var(--sf-primary))]">{I.shield}</span>
      <span>{W[lang].together}</span>
    </p>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <h1 className="mb-4 text-2xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>
    {children}
  </h1>
);

/* ---------------- sign-in: the mobile, then the code ---------------- */

function SignIn({ lang, onDone, onClose }: { lang: Lang; onDone: () => void; onClose: () => void }) {
  const w = W[lang];
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  /* (the mobile and the code can't change while they are sent: what the page says next is about them) */
  const form = useSending();
  const [error, setError] = useSaid([step, phone, code]);
  /* a code sent whose answer was lost */
  const lost = useRef(false);
  const [wait, setWait] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);
  const phoneBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    (step === "code" ? codeBox : phoneBox).current?.focus({ preventScroll: true });
  }, [step]);
  const why = (status: number, result: unknown) => (result === "slow-down" || status === 429 ? w.slow : result === "off" ? w.off : result === "invalid" ? phoneError[lang] : w.net);

  const send = async () => {
    setError("");
    if (!jordanMobile(phone)) return setError(phoneError[lang]);
    const r = await form.send(() => post("/api/shopper/code", { phone, lang }));
    if (!r) return;
    if (r.json?.result !== "sent") return setError(why(r.status, r.json?.result));
    form.reset();
    setStep("code");
    setCode("");
    setWait(typeof r.json.resend === "number" ? r.json.resend : 60);
  };
  const check = async () => {
    setError("");
    if (!/^\d{6}$/.test(code)) return setError(w.codeShort);
    const r = await form.send(() => post("/api/shopper/verify", { phone, code }));
    if (!r) return;
    const ok = r.json?.result === "ok";
    /* no answer, now or the time before: that try may have signed him in and used the code up, so "wrong" would not be
       true. The server is asked who is signed in */
    const unsure = r.status === 0 || r.status >= 500;
    if (ok || unsure || lost.current) await refreshShopper();
    if (ok || ((unsure || lost.current) && me.status === "in")) return onDone();
    lost.current = unsure;
    setError(r.json?.result === "wrong" || r.json?.result === "invalid" ? w.wrong : why(r.status, r.json?.result));
  };
  const shownPhone = `0${jordanMobile(phone)}`.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

  return (
    <div className="mx-auto max-w-md">
      <button type="button" onClick={onClose} className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
        <span className="rotate-180">{I.chevron}</span>
        {lang === "ar" ? "العودة إلى المتجر" : "Back to the store"}
      </button>
      <div className={`${card} p-6 sm:p-8`} style={cardRadius}>
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-full" style={{ background: TINT }}>{I.user}</span>
        <Heading>{step === "phone" ? w.signIn : w.codeTitle}</Heading>
        <p className="mb-6 text-sm leading-relaxed opacity-75">{w.together}</p>
        <form
          ref={form.hold}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void (step === "phone" ? send() : check());
          }}
        >
          {step === "phone" ? (
            <>
              <label htmlFor="shopper-phone" className="mb-2 block text-sm font-bold">{w.phone}</label>
              <div dir="ltr" className="flex items-stretch">
                <span className="grid place-items-center border border-e-0 border-black/20 bg-black/[0.03] px-3 text-[15px] font-semibold" style={{ borderStartStartRadius: "var(--sf-ri)", borderEndStartRadius: "var(--sf-ri)" }}>+962</span>
                <input
                  ref={phoneBox}
                  id="shopper-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="7X XXX XXXX"
                  value={phone}
                  onChange={(e) => setPhone(typedPhone(e.target.value))}
                  aria-invalid={!!error || undefined}
                  aria-describedby="shopper-phone-hint"
                  className={field}
                  style={{ borderStartStartRadius: 0, borderEndStartRadius: 0, borderStartEndRadius: "var(--sf-ri)", borderEndEndRadius: "var(--sf-ri)" }}
                />
              </div>
              <p id="shopper-phone-hint" className="mt-2 text-xs opacity-60">{w.phoneHint}</p>
            </>
          ) : (
            <>
              <p className="mb-4 text-sm leading-relaxed">{w.codeSent.replace("{phone}", "⁦" + shownPhone + "⁩")}</p>
              <label htmlFor="shopper-code" className="mb-2 block text-sm font-bold">{w.code}</label>
              <input
                ref={codeBox}
                id="shopper-code"
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••••"
                value={code}
                onChange={(e) => setCode(codeDigits(e.target.value))}
                aria-invalid={!!error || undefined}
                className={`${field} text-center text-xl font-bold tracking-[0.5em]`}
                style={fieldRadius}
              />
            </>
          )}
          {error && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: RED }}>{error}</p>}
          <button type="submit" disabled={form.busy} data-save-state="" className={`${primaryBtn} mt-6 w-full`} style={primaryStyle}>
            {form.busy ? (step === "phone" ? w.sending : w.checking) : step === "phone" ? w.sendCode : w.confirm}
          </button>
        </form>
        {step === "code" ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <button type="button" disabled={wait > 0 || form.busy} onClick={() => void send()} className="font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline disabled:font-medium disabled:text-sf-text/50 disabled:no-underline">
              {wait > 0 ? w.resendIn.replace("{s}", secondsText(wait, lang)) : w.resend}
            </button>
            <button type="button" disabled={form.busy} onClick={() => setStep("phone")} className="font-semibold opacity-70 hover:underline">{w.changeNumber}</button>
          </div>
        ) : (
          <p className="mt-5 text-xs leading-relaxed opacity-60">{w.madeByOrder}</p>
        )}
      </div>
    </div>
  );
}

/* ---------------- his orders, in every Bastah store ---------------- */

/* "Hello {name}" with the name isolated (<bdi>), so an Arabic name in an English store (or the other way) keeps the line's
   own direction and alignment. In a flex line: a long name is cut at its own end, never at its first letters */
const hello = (line: string, name: string) => {
  const [a, b = ""] = line.split("{name}");
  return (
    <>
      {a}
      <bdi className="cut-end">{name}</bdi>
      {b}
    </>
  );
};
const dateIn = (ms: number, lang: Lang) => dateText(ms, lang, "weekdayDay");

function OrdersPage({ lang, prices, pending, compact }: { lang: Lang; prices: Lang; pending: boolean; compact: boolean }) {
  const w = W[lang];
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const r = await fetch("/api/shopper/orders", { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } });
      if (r.status === 401) return void refreshShopper(true);
      const j = (await r.json()) as { result?: string; account?: unknown; orders?: Order[] };
      if (j.result !== "ok" || !Array.isArray(j.orders)) throw new Error("bad");
      if (await notThisAccount(j.account)) throw new Error("other account");
      setOrders(j.orders);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const list = (orders ?? []).filter((o) => !pending || o.awaitingPayment);
  const money = (n: number) => (
    <Jod n={n} lang={prices} className="whitespace-nowrap" curClass="font-semibold opacity-60" />
  );
  return (
    <section aria-labelledby="shopper-orders-h">
      <h1 id="shopper-orders-h" className="mb-3 text-2xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{pending ? w.pending : w.orders}</h1>
      {/* the filter: «الكل» only (a delivered order is rated from its details: RateOrder) */}
      {!pending && (
        <div className="mb-5 flex gap-2">
          <span aria-current="true" className="px-4 py-1.5 text-xs font-bold ring-1 ring-[var(--sf-text)]" style={{ borderRadius: "var(--sf-pill)" }}>{w.all}</span>
        </div>
      )}
      {failed ? (
        <div className={`${card} px-6 py-10 text-center`} style={cardRadius}>
          <p className="text-sm font-semibold">{w.loadFailed}</p>
          <button type="button" onClick={() => void load()} className="mt-3 text-sm font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline">{w.retry}</button>
        </div>
      ) : orders === null ? (
        <p role="status" className="py-10 text-center text-sm opacity-60">{w.loading}</p>
      ) : list.length === 0 ? (
        /* the app's empty state (components/dash/EmptyState.tsx), drawn in the store's own colours: a big card, an icon,
           a title and a line */
        <div className={`${card} flex flex-col items-center px-6 py-14 text-center`} style={cardRadius}>
          <span className="mb-3 grid h-14 w-14 place-items-center rounded-full text-[var(--sf-primarytext,var(--sf-primary))]" style={{ background: TINT }}>{pending ? I.pending : I.orders}</span>
          <p className="text-base font-bold">{pending ? w.noPending : w.noOrders}</p>
          <p className="mt-1 max-w-sm text-sm opacity-65">{pending ? w.noPendingHint : w.noOrdersHint}</p>
        </div>
      ) : (
        <>
          {!compact && (
            <div className="grid grid-cols-[1.1fr_1.3fr_1.3fr_1fr_1.6fr_24px] gap-4 px-5 pb-2 text-xs font-bold opacity-60">
              <span>{w.number}</span>
              <span>{w.store}</span>
              <span>{w.status}</span>
              <span>{w.total}</span>
              <span>{w.date}</span>
              <span />
            </div>
          )}
          <ul className="space-y-3">
            {list.map((o) => {
              const isOpen = open === o.key;
              return (
                <li key={o.key} className={card} style={cardRadius}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`order-${o.key}`}
                    onClick={() => setOpen(isOpen ? null : o.key)}
                    className={`w-full px-5 py-4 text-start ${compact ? "flex flex-col gap-1.5" : /* beside the menu on a tablet the row has no room for its columns: stacked, as on a phone */ "flex flex-col gap-1.5 lg:grid lg:grid-cols-[1.1fr_1.3fr_1.3fr_1fr_1.6fr_24px] lg:items-center lg:gap-4"} text-sm`}
                  >
                    <span dir="ltr" className={`font-extrabold ${compact ? "" : "text-start"}`}>#{o.number}</span>
                    <span className="truncate font-semibold"><bdi className="cut-end">{o.store.name}</bdi></span>
                    <StatusTag status={o.status} way={wayOf(o)} awaiting={o.awaitingPayment && !pending} lang={lang} />
                    <span className="font-semibold">{money(o.total)}</span>
                    <span className="opacity-75">{dateIn(o.created, lang)}</span>
                    {!compact && <span className={`hidden justify-self-end transition-transform lg:block ${isOpen ? "rotate-90" : ""}`}>{I.chevron}</span>}
                  </button>
                  {pending && <HowToPay o={o} lang={lang} />}
                  {isOpen && <OrderDetails id={`order-${o.key}`} o={o} lang={lang} money={money} onRated={(rating, status) => setOrders((l) => l?.map((x) => (x.key === o.key ? { ...x, rating: rating ?? undefined, ...(status ? { status } : {}) } : x)) ?? l)} />}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function StatusTag({ status, way, awaiting, lang }: { status: Order["status"]; way: NoticeWay; awaiting: boolean; lang: Lang }) {
  const w = W[lang];
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1.5 opacity-85">
        {I.clock}
        {statusWord(status, way, lang)}
      </span>
      {awaiting && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">{w.awaiting}</span>}
    </span>
  );
}

/* how to pay an order waiting for his payment: Diwan's note for that way to pay, else the line every store's checkout
   shows (components/storefront/Cart.tsx) */
function HowToPay({ o, lang }: { o: Order; lang: Lang }) {
  const w = W[lang];
  const { pay } = o;
  const platform = usePublicSettings();
  const note = payNote(platform, storePayKey(pay), lang) || (pay === "card" ? w.cardHow : w.cliqHow);
  return (
    <div className="mx-5 mb-4 flex items-start gap-3 px-4 py-3 text-sm" style={{ background: TINT, borderRadius: "var(--sf-ri)" }}>
      <span className="shrink-0 font-bold">{w.howToPay}: <PaymentMark method={pay} name={payNameOf(o, lang)} /></span>
      <span dir="auto" className="opacity-80">{note}</span>
    </div>
  );
}

function OrderDetails({ id, o, lang, money, onRated }: { id: string; o: Order; lang: Lang; money: (n: number) => ReactNode; onRated: Rated }) {
  const w = W[lang];
  const returns = usePublicSettings().order_returns;
  /* the rating form was here and the server said the order is no longer delivered, with no rating of his kept (never
     rated, or just deleted): the form goes and a note says why in its place, never nothing */
  const [rateClosed, setRateClosed] = useState(false);
  const rated: Rated = (rating, status) => {
    onRated(rating, status);
    if (!rating && status && status !== "delivered") setRateClosed(true);
  };
  const row = (k: string, v: ReactNode, strong = false) => (
    <div className={`flex items-center justify-between gap-4 ${strong ? "pt-2 text-base font-extrabold" : ""}`}>
      <span className={strong ? "" : "opacity-70"}>{k}</span>
      <span>{v}</span>
    </div>
  );
  return (
    <div id={id} className="border-t border-black/[0.06] px-5 pb-5 pt-4 text-sm">
      <h2 className="mb-3 font-bold">{w.details}</h2>
      <ul className="divide-y divide-black/[0.05]">
        {o.items.map((it, i) => (
          <li key={i} className="flex items-center gap-3 py-2.5">
            {it.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={it.image} alt="" className="h-12 w-12 shrink-0 object-cover" style={{ borderRadius: "var(--sf-ri)" }} />
            ) : (
              <span aria-hidden className="h-12 w-12 shrink-0" style={{ background: TINT, borderRadius: "var(--sf-ri)" }} />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold"><bdi className="cut-end">{lineName(it, lang)}</bdi></span>
              <span className="block text-xs opacity-65">
                {w.qty}: {it.qty}
                {it.size ? ` · ${w.size}: ${it.size}` : ""}
                {it.colour ? ` · ${w.colour}: ${colourName(it.colour, lang)}` : ""}
              </span>
            </span>
            <span className="shrink-0 font-semibold">{money(it.price * it.qty)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 space-y-1.5 border-t border-black/[0.06] pt-3">
        {row(w.subtotal, money(o.subtotal))}
        {o.discount > 0 && row(w.discount, money(-o.discount))}
        {/* the same words as the checkout and the emailed receipt */}
        {o.fulfil === "delivery" && !o.noShip && row(w.delivery, o.delivery > 0 ? money(o.delivery) : o.feeOpen ? w.feeByStore : w.free)}
        {row(o.feeOpen ? w.beforeDelivery : w.grand, money(o.total), true)}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span>
          <span className="opacity-70">{w.payWith}: </span>
          <b><PaymentMark method={o.pay} name={payNameOf(o, lang)} /></b>
          {o.paid ? <span className="ms-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">{w.paid}</span> : null}
        </span>
        <span className="opacity-80">{o.noShip ? null : o.fulfil === "pickup" ? w.pickup : o.city ? w.deliverTo.replace("{city}", inLang(o.city, KNOWN_CITIES, lang)) : w.deliverHome}</span>
        {returns.on && o.status === "delivered" && o.store.slug && (
          <a href={`/${encodeURIComponent(o.store.slug)}?account=returns#o=${o.number}`} className="inline-flex min-h-10 items-center border border-black/35 px-4 font-bold hover:bg-black/[0.03]" style={{ borderRadius: "var(--sf-pill)" }}>
            {lang === "ar" ? "طلب إرجاع" : "Request a return"}
          </a>
        )}
        {o.store.slug && (
          <a href={`/${encodeURIComponent(o.store.slug)}`} className="ms-auto inline-flex items-center gap-1 font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline">
            {w.visit} «<bdi>{o.store.name}</bdi>»
            {I.chevron}
          </a>
        )}
      </div>
      {o.nextCode && (
        <div className="mt-4 px-4 py-3 text-sm" style={{ background: TINT, borderRadius: "var(--sf-ri)" }}>
          <p className="font-bold">
            {w.nextCode} <bdi dir="ltr" className="select-all">{o.nextCode.code}</bdi>
          </p>
          <p className="mt-0.5 text-xs opacity-80">{w.nextCodeUntil.replace("{date}", dateText(o.nextCode.ends, lang, "day"))}</p>
        </div>
      )}
      {/* rated once it was delivered: his rating stays his to hide or delete whatever the order's status now */}
      {o.status === "delivered" || o.rating ? (
        <RateOrder o={o} lang={lang} onRated={rated} />
      ) : (
        rateClosed && (
          <div className="mt-5 border-t border-black/[0.06] pt-4">
            <h3 className="font-bold">{w.rate}</h3>
            <p role="status" className="mt-0.5 text-xs opacity-65">{doneIn(w.rateClosed, o, lang)}</p>
          </div>
        )
      )}
    </div>
  );
}

/* «قيّم طلبك» / "Rate your order": a delivered order's stars, his words and whether the store's page may show it (with his
   first name and city only: server/storeRatings.ts). He can change it later; it is sent to POST /api/shopper/rating.
   He can delete it too, and once the order is no longer delivered (refunded, cancelled) his stars and words stay as they
   are while he can still hide or delete it (the store's page shows only delivered orders' ratings). */
function RateOrder({ o, lang, onRated }: { o: Order; lang: Lang; onRated: Rated }) {
  const w = W[lang];
  const uid = useId();
  const [stars, setStars] = useState(o.rating?.stars ?? 0);
  const [text, setText] = useState(o.rating?.text ?? "");
  const [show, setShow] = useState(o.rating?.show ?? false);
  /* the form as it is now, for an answer that comes later: what he changed meanwhile stays (ratingRules.ts ratingAfter) */
  const now = useRef<RatingForm>({ stars, text, show });
  now.current = { stars, text, show };
  const [state, setState] = useState<"idle" | "sending" | "sent" | "deleting">("idle");
  const [problem, setProblem] = useState("");
  /* no longer delivered: only whether it shows, or deleting it */
  const notNow = o.status !== "delivered";
  /* The server's answer (server/storeRatings.ts RateAnswer): the order's status now and its rating as saved, put on the
     order in his list, so the page follows what was really kept (an order refunded since the page opened: only `show`
     was saved, or nothing when he never rated it, and the form then closes). Answers whether what he sent is what was
     saved, and whether he changed the form since (`sent`: as it was then). */
  const settle = (json: Record<string, unknown> | null, sent: RatingForm): { kept: boolean; changed: boolean } => {
    const st = isOrderStatus(json?.status) ? json.status : undefined;
    const r = json?.rating && typeof json.rating === "object" ? (json.rating as Record<string, unknown>) : null;
    const saved: Rating | null = r && typeof r.stars === "number" && typeof r.text === "string" ? { stars: r.stars, text: r.text, show: r.show === true } : null;
    onRated(saved, st);
    const { form, changed } = ratingAfter(sent, now.current, saved, (st ?? o.status) === "delivered");
    setStars(form.stars);
    setText(form.text);
    setShow(form.show);
    return { kept: json?.result === "ok" || (json?.result === "shown-only" && !!saved && saved.stars === sent.stars && saved.text === sent.text.trim()), changed };
  };
  const send = async () => {
    if (!stars) return setProblem(w.rateNoStars);
    setProblem("");
    setState("sending");
    try {
      const sent = now.current;
      const r = await post("/api/shopper/rating", { account: me.account, key: o.key, stars: sent.stars, text: sent.text.trim(), show: sent.show });
      if (r.status === 401) return void refreshShopper(true);
      if (r.json?.result === "other-account") await refreshShopper();
      const known = r.json?.result === "ok" || r.json?.result === "shown-only" || r.json?.result === "not-delivered";
      if (!known) throw new Error("refused");
      const { kept, changed } = settle(r.json, sent);
      /* changed while it was on its way: the button offers to send that too */
      if (kept) setState(changed ? "idle" : "sent");
      else {
        /* his stars or words were not kept (the order is no longer delivered): said, never "sent". The form now shows
           what was kept, read-only, so a press again only saves whether it shows, never another refusal */
        setState("idle");
        setProblem(doneIn(w.rateKept, o, lang));
      }
    } catch {
      setState("idle");
      setProblem(w.rateFailed);
    }
  };
  const remove = async () => {
    setProblem("");
    setState("deleting");
    try {
      const sent = now.current;
      const r = await post("/api/shopper/rating", { account: me.account, key: o.key, remove: true });
      if (r.status === 401) return void refreshShopper(true);
      if (r.json?.result === "other-account") await refreshShopper();
      if (r.status !== 200) throw new Error("refused");
      setState("idle");
      settle(r.json && { ...r.json, rating: null }, sent);
    } catch {
      setState("idle");
      setProblem(w.rateDeleteFailed);
    }
  };
  /* a change after it was sent offers to send again */
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setProblem("");
    if (state === "sent") setState("idle");
  };
  return (
    <div className="mt-5 border-t border-black/[0.06] pt-4">
      <h3 className="font-bold">{w.rate}</h3>
      <p className="mt-0.5 text-xs opacity-65">{notNow ? doneIn(w.rateNotNow, o, lang) : w.rateHint}</p>
      <div className="mt-3 flex items-center gap-1" role="radiogroup" aria-label={w.rate}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={w.rateStars.replace("{n}", String(n))} disabled={notNow} onClick={() => edit(setStars)(n)} className="p-0.5 transition enabled:hover:scale-110">
            {/* the same star as the store's reviews block (sections.tsx Reviews) */}
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill={n <= stars ? "#f5b301" : "#d1d5db"} aria-hidden>
              <path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" />
            </svg>
          </button>
        ))}
      </div>
      <label htmlFor={`${uid}-t`} className="mt-3 block text-xs font-bold opacity-75">{w.rateText}</label>
      <textarea id={`${uid}-t`} dir="auto" rows={3} maxLength={RATING_TEXT_MAX} value={text} readOnly={notNow} onChange={(e) => edit(setText)(e.target.value)} className={`${field} mt-1 h-auto resize-none py-3 read-only:opacity-70`} style={fieldRadius} />
      <div className="mt-3 flex items-start gap-3">
        {/* a switch, like «الرسائل الترويجية»: the store's colour when on, a white knob */}
        <button
          type="button"
          role="switch"
          aria-checked={show}
          aria-labelledby={`${uid}-s`}
          aria-describedby={`${uid}-sh`}
          onClick={() => edit(setShow)(!show)}
          className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-primary)]"
          style={{ background: show ? "var(--sf-primary)" : "rgba(0,0,0,0.22)" }}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${show ? "start-6" : "start-1"}`} />
        </button>
        <div className="min-w-0">
          <p id={`${uid}-s`} className="font-semibold">{w.rateShow}</p>
          <p id={`${uid}-sh`} className="mt-0.5 text-xs opacity-65">{w.rateShowHint}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled={state === "sending" || state === "deleting"} onClick={() => void send()} className={`${primaryBtn} min-w-[160px]`} style={primaryStyle}>
          {state === "sending" ? w.rateSending : state === "sent" ? `✓ ${w.rateSent}` : o.rating ? w.rateUpdate : w.rateSend}
        </button>
        {o.rating && (
          <button type="button" disabled={state === "sending" || state === "deleting"} onClick={() => void remove()} className="text-sm font-bold underline-offset-4 hover:underline disabled:opacity-50" style={{ color: RED }}>
            {state === "deleting" ? w.removing : w.rateDelete}
          </button>
        )}
        {problem && <p role="alert" className="text-sm font-semibold" style={{ color: RED }}>{problem}</p>}
      </div>
    </div>
  );
}

/* ---------------- «حسابي» ---------------- */

type Profile = { name: string; firstName: string; lastName: string; phone: string; email: string; birthday: string; gender: "m" | "f" | ""; promo: boolean };

/* `account`: the tag of the account these details are of, sent back with every change of them */
function useProfile() {
  const [p, setP] = useState<Profile | null>(null);
  const [account, setAccount] = useState("");
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const r = await fetch("/api/shopper/profile", { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } });
      if (r.status === 401) return void refreshShopper(true);
      const j = (await r.json()) as { result?: string; account?: unknown; profile?: Profile };
      if (j.result !== "ok" || !j.profile) throw new Error("bad");
      if (await notThisAccount(j.account)) throw new Error("other account");
      setAccount(me.account);
      setP(j.profile);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { p, setP, account, failed, load };
}

function ProfilePage({ lang }: { lang: Lang }) {
  const w = W[lang];
  const { p, setP, account, failed, load } = useProfile();
  /* the form as it is now, for a save's answer: what he typed while it was saving stays */
  const pNow = useRef<Profile | null>(null);
  pNow.current = p;
  const [errors, setErrors] = useBoxErrors<{ firstName?: string; email?: string; birthday?: string }>({ firstName: p?.firstName, email: p?.email, birthday: p?.birthday });
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const box = useRef<HTMLFormElement>(null);
  const tone = useStoreTone(box, !!p);
  if (failed)
    return (
      <div className={`${card} px-6 py-10 text-center`} style={cardRadius}>
        <p className="text-sm font-semibold">{w.net}</p>
        <button type="button" onClick={() => void load()} className="mt-3 text-sm font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline">{w.retry}</button>
      </div>
    );
  if (!p) return <p role="status" className="py-10 text-center text-sm opacity-60">{w.loading}</p>;
  const edit = (k: keyof Profile, v: string) => {
    setP({ ...p, [k]: v });
    if (state !== "saving") setState("idle");
  };
  const save = async () => {
    setState("saving");
    const sent = p;
    try {
      const r = await post("/api/shopper/profile", { account, firstName: p.firstName, lastName: p.lastName, email: p.email, birthday: p.birthday, gender: p.gender });
      if (r.json?.result === "ok") {
        /* a change typed while it was saving stays, and the button offers Save again; otherwise the saved values show */
        const changed = JSON.stringify(pNow.current) !== JSON.stringify(sent);
        if (r.json.profile && !changed) setP(r.json.profile as Profile);
        setErrors({});
        setState(changed ? "idle" : "saved");
        void refreshShopper();
      } else if (r.status === 401) void refreshShopper(true);
      else if (r.json?.result === "invalid" && Array.isArray(r.json.fields)) {
        /* (a box he corrected while it was saving is not the one refused) */
        const bad = (r.json.fields as (keyof Profile)[]).filter((k) => pNow.current?.[k] === sent[k]);
        setErrors({ ...(bad.includes("firstName") ? { firstName: w.errFirst } : {}), ...(bad.includes("email") ? { email: w.errEmail } : {}), ...(bad.includes("birthday") ? { birthday: w.errBirthday } : {}) });
        setState("idle");
      } else {
        /* another shopper is signed in now: nothing was saved, and the page opens again as that person's */
        if (r.json?.result === "other-account") await refreshShopper();
        setState("failed");
      }
    } catch {
      setState("failed");
    }
  };
  const err = (k: keyof typeof errors) => (errors[k] ? <p role="alert" className="mt-1.5 text-xs font-semibold" style={{ color: RED }}>{errors[k]}</p> : null);
  const label = "mb-2 block text-sm font-bold";
  return (
    <section aria-labelledby="shopper-profile-h">
      <h1 id="shopper-profile-h" className="mb-4 text-2xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{w.account}</h1>
      <form
        ref={box}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (state !== "saving") void save();
        }}
        className={`${card} grid gap-5 p-6 sm:p-8`}
        style={cardRadius}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="sh-first" className={label}>{w.firstName}</label>
            <input id="sh-first" dir="auto" autoComplete="given-name" maxLength={SHOPPER_NAME_MAX} value={p.firstName} onChange={(e) => edit("firstName", e.target.value)} aria-invalid={!!errors.firstName || undefined} className={field} style={fieldRadius} />
            {err("firstName")}
          </div>
          <div>
            <label htmlFor="sh-last" className={label}>{w.lastName}</label>
            <input id="sh-last" dir="auto" autoComplete="family-name" maxLength={SHOPPER_NAME_MAX} value={p.lastName} onChange={(e) => edit("lastName", e.target.value)} className={field} style={fieldRadius} />
          </div>
        </div>
        <div>
          <label htmlFor="sh-phone" className={label}>{w.phone}</label>
          <input id="sh-phone" dir="ltr" readOnly disabled value={`+962 ${p.phone.replace(/^(\d{2})(\d{3})(\d{4})$/, "$1 $2 $3")}`} aria-describedby="sh-phone-note" className={`${field} text-start`} style={fieldRadius} />
          <p id="sh-phone-note" className="mt-1.5 text-xs opacity-60">{w.phoneNote}</p>
        </div>
        <div>
          <label htmlFor="sh-email" className={label}>{w.email}</label>
          <input id="sh-email" dir="ltr" type="email" inputMode="email" autoComplete="email" maxLength={EMAIL_MAX} placeholder="name@example.com" value={p.email} onChange={(e) => edit("email", e.target.value)} aria-invalid={!!errors.email || undefined} className={`${field} text-start`} style={fieldRadius} />
          {err("email")}
        </div>
        {/* the tone here too: the field's open / focus ring reads --primary */}
        <div style={tone}>
          <label htmlFor="sh-birthday" className={label}>{w.birthday}</label>
          <DatePicker
            id="sh-birthday"
            value={p.birthday}
            onChange={(v) => edit("birthday", v)}
            mode="birth"
            lang={lang}
            min="1900-01-01"
            max={latestBirthday()}
            aria-invalid={!!errors.birthday || undefined}
            tone={tone}
            className="!h-12 !rounded-[var(--sf-ri)] !border-black/20 !text-[15px] !text-[var(--sf-text)] [font-family:inherit] focus-visible:!border-[var(--sf-primary)] focus-visible:!shadow-[0_0_0_3px_color-mix(in_srgb,var(--sf-primary)_30%,transparent)]"
          />
          {err("birthday")}
        </div>
        <fieldset>
          <legend className={label}>{w.gender}</legend>
          <div className="flex gap-3">
            {(["m", "f"] as const).map((g) => {
              const on = p.gender === g;
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={on}
                  onClick={() => edit("gender", on ? "" : g)}
                  className="h-11 min-w-[96px] px-5 text-[15px] font-semibold transition"
                  style={{ borderRadius: "var(--sf-ri)", border: `1.5px solid ${on ? "var(--sf-primary)" : "rgba(0,0,0,0.2)"}`, background: on ? TINT : "white", fontWeight: on ? 700 : 500 }}
                >
                  {g === "m" ? w.male : w.female}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <button type="submit" disabled={state === "saving"} className={`${primaryBtn} min-w-[160px]`} style={primaryStyle}>
            {state === "saving" ? w.saving : state === "saved" ? `✓ ${w.saved}` : w.save}
          </button>
          {state === "failed" && <p role="alert" className="text-sm font-semibold" style={{ color: RED }}>{w.errSave}</p>}
          <span aria-live="polite" className="sr-only">{state === "saved" ? w.saved : ""}</span>
        </div>
      </form>
    </section>
  );
}

/* ---------------- «الإعدادات» ---------------- */

function SettingsPage({ lang, onGone }: { lang: Lang; onGone: () => void }) {
  const w = W[lang];
  const { p, setP, account, failed, load } = useProfile();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [problem, setProblem] = useState("");
  if (failed)
    return (
      <div className={`${card} px-6 py-10 text-center`} style={cardRadius}>
        <p className="text-sm font-semibold">{w.net}</p>
        <button type="button" onClick={() => void load()} className="mt-3 text-sm font-bold text-[var(--sf-primarytext,var(--sf-primary))] hover:underline">{w.retry}</button>
      </div>
    );
  if (!p) return <p role="status" className="py-10 text-center text-sm opacity-60">{w.loading}</p>;
  const toggle = async () => {
    const want = !p.promo;
    setBusy(true);
    setProblem("");
    setP({ ...p, promo: want });
    try {
      const r = await post("/api/shopper/promo", { account, on: want });
      if (r.json?.result !== "ok") {
        setP({ ...p, promo: !want });
        setProblem(r.status === 401 ? "" : r.status === 0 ? w.net : w.errSave);
        if (r.status === 401) void refreshShopper(true);
        if (r.json?.result === "other-account") await refreshShopper();
      }
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setRemoving(true);
    setProblem("");
    try {
      const r = await post("/api/shopper/delete", { account, confirm: "delete" });
      if (r.json?.result === "ok") {
        setOut();
        forgetCheckouts();
        setAsk(false);
        onGone();
        return;
      }
      /* signed out meanwhile (his session ended, or an earlier press deleted it and its answer got lost): the sign-in
         shows, as on the other pages */
      if (r.status === 401) {
        forgetCheckouts();
        setAsk(false);
        void refreshShopper(true);
        return;
      }
      if (r.json?.result === "other-account") {
        /* another shopper is signed in now: nothing was deleted */
        setAsk(false);
        await refreshShopper();
      }
      setProblem(r.status === 0 ? w.net : w.errSave);
    } finally {
      setRemoving(false);
    }
  };
  const rowCls = "flex items-center gap-4 px-6 py-5";
  return (
    <section aria-labelledby="shopper-settings-h">
      <h1 id="shopper-settings-h" className="mb-4 text-2xl font-extrabold text-[var(--sf-title,var(--sf-text))]" style={{ fontFamily: "var(--sf-heading)" }}>{w.settings}</h1>
      <div className={`${card} divide-y divide-black/[0.06]`} style={cardRadius}>
        <div className={rowCls}>
          <span className="shrink-0 opacity-75">{I.megaphone}</span>
          <div className="min-w-0 flex-1">
            <p id="sh-promo" className="font-bold">{w.promo}</p>
            <p id="sh-promo-text" className="mt-0.5 text-xs opacity-65">{w.promoText}</p>
          </div>
          {/* a switch: the store's colour when on, a white knob */}
          <button
            type="button"
            role="switch"
            aria-checked={p.promo}
            aria-labelledby="sh-promo"
            aria-describedby="sh-promo-text"
            disabled={busy}
            onClick={() => void toggle()}
            className="relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-primary)]"
            style={{ background: p.promo ? "var(--sf-primary)" : "rgba(0,0,0,0.22)" }}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${p.promo ? "start-6" : "start-1"}`} />
          </button>
        </div>
        {/* (the button goes under the words when the row is too narrow for both: a phone) */}
        <div className={`${rowCls} flex-wrap`}>
          <span className="shrink-0 opacity-75">{I.userX}</span>
          <div className="min-w-0 flex-1 basis-[11rem]">
            <p className="font-bold">{w.remove}</p>
            <p className="mt-0.5 text-xs leading-relaxed opacity-65">{w.removeText}</p>
          </div>
          <button type="button" onClick={() => setAsk(true)} className="ms-auto h-10 shrink-0 px-5 text-sm font-bold transition hover:bg-red-50" style={{ color: RED, border: `1.5px solid ${RED}`, borderRadius: "var(--sf-pill)" }}>
            {w.remove}
          </button>
        </div>
      </div>
      {problem && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: RED }}>{problem}</p>}
      {ask && <ConfirmRemove lang={lang} busy={removing} onYes={() => void remove()} onNo={() => setAsk(false)} />}
    </section>
  );
}

export function ConfirmRemove({ lang, busy, onYes, onNo }: { lang: Lang; busy: boolean; onYes: () => void; onNo: () => void }) {
  const w = W[lang];
  const box = useRef<HTMLDivElement>(null);
  const no = useRef<HTMLButtonElement>(null);
  /* while the account is being deleted nothing closes it: Cancel would not stop that, and its answer is seen */
  useWindowFocus(true, box, busy ? () => {} : onNo, { first: no });
  return (
    <div ref={box} tabIndex={-1} className="fixed inset-0 z-[80] grid place-items-center p-4 outline-none" role="alertdialog" aria-modal="true" aria-labelledby="sh-rm-h" aria-describedby="sh-rm-t">
      <button type="button" aria-label={w.cancel} tabIndex={-1} disabled={busy} onClick={onNo} className="absolute inset-0 bg-black/40" />
      <div className="relative w-full max-w-md bg-white p-6 text-[var(--sf-text)] shadow-2xl" style={cardRadius}>
        <h2 id="sh-rm-h" className="text-lg font-extrabold" style={{ fontFamily: "var(--sf-heading)" }}>{w.removeAsk}</h2>
        <p id="sh-rm-t" className="mt-2 text-sm leading-relaxed opacity-75">{w.removeText} {w.removeSure}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button ref={no} type="button" disabled={busy} onClick={onNo} className="h-11 px-5 text-sm font-bold ring-1 ring-black/15 disabled:opacity-60" style={{ borderRadius: "var(--sf-pill)" }}>{w.cancel}</button>
          <button type="button" disabled={busy} onClick={onYes} className="h-11 px-5 text-sm font-bold text-white disabled:opacity-60" style={{ background: RED, borderRadius: "var(--sf-pill)" }}>
            {busy ? w.removing : w.removeYes}
          </button>
        </div>
      </div>
    </div>
  );
}
