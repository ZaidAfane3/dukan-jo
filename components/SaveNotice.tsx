"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "./Prefs";
import { SIGNED_OUT_ELSEWHERE, SIGNED_OUT_NOTE } from "./accounts";
import { onAccountChange } from "./accountChange";
import { signedInAs } from "./demoSandbox";
import { askPlanHref, type PlanAsk } from "./plans";
import { usePlan } from "./planClient";
import { planLockWords } from "./PlanLock";
import { signInAddress } from "./safe";
import { BACKGROUND_WENT, lastNotReady, noRoomKeys, SAVE_REFUSED, SAVE_WAITING, THEME_NOT_BOUGHT } from "./serverSync";
import { notSavedText } from "./ReadyToSell";
import { forgetNotSaved, noteShown, SAVE_PUT_RIGHT, stillNotSaved } from "./notSaved";
import { StackToast, ToastHost } from "./dash/Toast";

/* Says so when the server refused to keep a change for good (serverSync.ts SAVE_REFUSED): the page already shows the
   change, so without this the merchant would think it was saved. A suspended store is sent to its own page, so only
   these are said here; each goes once what it is about is saved (notSaved.ts). Shown on every merchant page, the store designer too (mounted by DemoBoot). It also says, once,
   that a tab was sent to sign in because its session ended (accounts.ts SIGNED_OUT_NOTE), and, until they have gone,
   that changes could not reach the server yet and wait in this browser (serverSync.ts SAVE_WAITING). Both are toasts in
   the shared stack (components/dash/Toast.tsx), which stay until closed; this also draws that stack on every merchant
   page (the store designer has no dashboard bar). */

export const words = {
  en: {
    "too-big": "Some changes were not saved: your store has run out of space. Remove some products or pictures, then try again.",
    "design-too-big": "Your store design was not saved: there is no room for the pictures in it. Your changes are still in the store designer on this device. Remove some of its pictures, then save again.",
    /* saved, but a picture in it is no longer on the server (app/api/store "gone") */
    "picture-gone-design": "A picture in your store design is no longer on Bastah, so customers won't see it. Choose it again in the store designer, then save.",
    "picture-gone-product": "A product photo is no longer on Bastah, so customers won't see it. Choose it again, then save the product.",
    "picture-gone": "A picture you saved is no longer on Bastah, so it won't show. Choose it again, then save.",
    "media-full": "A picture could not be uploaded: your store's space for pictures is full. Remove some pictures to make room.",
    "background-gone": "The page background was not saved: its file is no longer on this device or can't be used. Choose it again in the store designer.",
    "media-day": "A picture could not be uploaded: you've uploaded a lot today. You can upload again tomorrow.",
    /* the design was saved, its new page background not yet (serverSync.ts keepLiveBackground) */
    "background-day": "Your store keeps the page background it had, because you've uploaded a lot today. The new one is still in the store designer, not saved. Save it there again tomorrow.",
    "background-full": "Your store keeps the page background it had, because its space for pictures is full. The new one is still in the store designer, not saved. Remove some pictures, then save it there again.",
    "background-later": "Your store keeps the page background it had, because the new one could not be uploaded. It is still in the store designer, not saved. Save it there again in a little while.",
    invalid: "Some changes could not be saved. Reload the page and try again.",
    "slug-taken": "Your store link was not saved: another store already uses it. Choose another link.",
    "slug-reserved": "Your store link was not saved: this name is reserved. Choose another link.",
    "signed-out": "You were signed out. Sign in again to keep working.",
    "signed-out-elsewhere": "You were signed out because you signed in on another device. Your account works on one device at a time. Sign in here to carry on: your unsaved changes are kept, and the other device will be signed out.",
    stale: "Couldn't save some changes. Reload to see the latest.",
    "design-stale": "Your design change was not saved: the store design was changed in another window or device after this page opened. The newest design is shown now, and your change is kept as a draft: open the store designer to see it.",
    "theme-not-bought": "This theme isn't bought yet. Buy it from the Theme store to use it.",
    "no-room": "Your store is bigger than this browser can hold, so part of it is not shown here and can't be changed from here. It is all safe on Bastah. Open your store in another browser, or remove products or pictures you don't need, then reload the page.",
    "not-ready": "Not saved: your store isn't ready to go live yet. Finish what's still missing (the setup steps, a way to pay, or delivery: with your own courier, Bastah approves its proof first, or turn on pickup), then save again.",
    "plan-products": "You've reached your plan's number of products. What you added is kept in Deleted products: restore it once there is room, or ask to upgrade.",
    "plan-next": "The next-order code isn't in your plan, so it was saved switched off.",
    "plan-video": "The background video isn't in your plan, so your store keeps the background it had.",
    waiting: "Your latest changes are not saved yet: no connection. They are kept on this device and will be saved by themselves once you are back online.",
    close: "Close",
  },
  ar: {
    "too-big": "لم تُحفظ بعض التعديلات: امتلأت مساحة متجرك. احذف بعض المنتجات أو الصور ثم حاول مرة أخرى.",
    "design-too-big": "لم يُحفظ تصميم متجرك: لا توجد مساحة للصور التي فيه. تعديلاتك ما زالت في مصمم المتجر على هذا الجهاز. احذف بعض صور التصميم ثم احفظ مرة أخرى.",
    "picture-gone-design": "إحدى صور تصميم متجرك لم تعد موجودة لدى بسطة، فلن يراها عملاؤك. اخترها مرة أخرى في مصمم المتجر ثم احفظ.",
    "picture-gone-product": "إحدى صور المنتجات لم تعد موجودة لدى بسطة، فلن يراها عملاؤك. اخترها مرة أخرى ثم احفظ المنتج.",
    "picture-gone": "إحدى الصور التي حفظتها لم تعد موجودة لدى بسطة، فلن تظهر. اخترها مرة أخرى ثم احفظ.",
    "media-full": "تعذّر رفع إحدى الصور: امتلأت مساحة الصور في متجرك. احذف بعض الصور لتتوفر مساحة.",
    "background-gone": "لم تُحفظ خلفية الصفحة: ملفها لم يعد على هذا الجهاز أو لا يمكن استخدامه. اخترها مرة أخرى في مصمم المتجر.",
    "media-day": "تعذّر رفع إحدى الصور: رفعت الكثير اليوم. يمكنك الرفع مرة أخرى غدًا.",
    "background-day": "بقيت خلفية صفحة متجرك كما كانت، لأنك رفعت الكثير اليوم. الخلفية الجديدة ما زالت في مصمم المتجر دون حفظ. احفظها هناك مرة أخرى غدًا.",
    "background-full": "بقيت خلفية صفحة متجرك كما كانت، لأن مساحة الصور في متجرك امتلأت. الخلفية الجديدة ما زالت في مصمم المتجر دون حفظ. احذف بعض الصور ثم احفظها هناك مرة أخرى.",
    "background-later": "بقيت خلفية صفحة متجرك كما كانت، لأن الخلفية الجديدة لم تُرفع. ما زالت في مصمم المتجر دون حفظ. احفظها هناك مرة أخرى بعد قليل.",
    invalid: "تعذّر حفظ بعض التعديلات. أعد تحميل الصفحة وحاول مرة أخرى.",
    "slug-taken": "لم يُحفظ رابط متجرك: متجر آخر يستخدمه. اختر رابطًا آخر.",
    "slug-reserved": "لم يُحفظ رابط متجرك: هذا الاسم محجوز. اختر رابطًا آخر.",
    "signed-out": "تم تسجيل خروجك. سجّل الدخول مجددًا لمتابعة العمل.",
    "signed-out-elsewhere": "سُجّل خروجك لأنك دخلت من جهاز آخر. يعمل حسابك على جهاز واحد في كل مرة. سجّل الدخول هنا للمتابعة: تعديلاتك غير المحفوظة باقية، وسيُسجَّل خروج الجهاز الآخر.",
    stale: "تعذّر حفظ بعض التعديلات. أعد تحميل الصفحة لترى أحدث نسخة.",
    "design-stale": "لم يُحفظ تعديلك على التصميم: تغيّر تصميم المتجر من نافذة أو جهاز آخر بعد فتح هذه الصفحة. يظهر الآن أحدث تصميم، وتعديلك محفوظ كمسودة: افتح تصميم المتجر لتراه.",
    "theme-not-bought": "لم تشترِ هذا الثيم بعد. اشترِه من متجر الثيمات لتستخدمه.",
    "no-room": "متجرك أكبر مما يتسع له هذا المتصفح، فلا يظهر جزء منه هنا ولا يمكن تعديله من هنا. بياناتك كلها محفوظة لدى بسطة. افتح متجرك من متصفح آخر، أو احذف ما لا تحتاجه من المنتجات أو الصور، ثم أعد تحميل الصفحة.",
    "not-ready": "لم يُحفظ: متجرك غير جاهز للنشر بعد. أكمل ما ينقصه (خطوات الإعداد، أو طريقة دفع، أو التوصيل: مع مندوبك الخاص توافق بسطة على إثباته أولًا، أو فعّل الاستلام من المتجر)، ثم احفظ مرة أخرى.",
    "plan-products": "وصلت إلى عدد المنتجات في باقتك. ما أضفته محفوظ في المنتجات المحذوفة: استعده حين تتوفر مساحة، أو اطلب الترقية.",
    "plan-next": "كود الطلب القادم ليس ضمن باقتك، فحُفظ متوقفًا.",
    "plan-video": "فيديو الخلفية ليس ضمن باقتك، فبقيت خلفية متجرك كما كانت.",
    waiting: "لم تُحفظ آخر تعديلاتك بعد: لا يوجد اتصال. هي محفوظة على هذا الجهاز وستُحفظ تلقائيًا عند عودة الاتصال.",
    close: "إغلاق",
  },
};
/* "no-room": the parts of the store this browser has no room for, by name (the rest of its keys are not named) */
const parts: Record<string, { en: string; ar: string }> = {
  "seen-products": { en: "products", ar: "المنتجات" },
  "seen-orders": { en: "orders you added yourself", ar: "الطلبات التي أضفتها بنفسك" },
  "seen-coupons": { en: "discounts", ar: "الخصومات" },
  "seen-pages": { en: "info pages", ar: "صفحات المعلومات" },
  "seen-storefront": { en: "store design", ar: "تصميم المتجر" },
  "seen-themes": { en: "themes", ar: "الثيمات" },
};
export const noRoomParts = (lang: "en" | "ar", keys: readonly string[]): string => {
  const named = keys.flatMap((k) => (Object.hasOwn(parts, k) ? [parts[k][lang]] : []));
  return named.length ? `${lang === "ar" ? "غير ظاهر هنا" : "Not shown here"}: ${named.join(lang === "ar" ? "، " : ", ")}.` : "";
};
/* the button to the theme store, on the theme he has not bought (ThemeStore.tsx ?theme=) */
const buyWords = { en: "Buy it", ar: "اشترِه" };
/* what his plan held back: the button to ask for the upgrade (components/plans.ts askPlanHref) */
export const PLAN_ASK: Record<PlanWhy, PlanAsk> = { "plan-products": "products", "plan-next": "nextOrder", "plan-video": "backgroundVideo" };
/* the button to sign in, on "You were signed out" when it shows anywhere but the sign-in page */
const signInWords = { en: "Sign in", ar: "تسجيل الدخول" };

type PlanWhy = "plan-products" | "plan-next" | "plan-video";
type Why = Exclude<keyof (typeof words)["en"], "close" | "waiting" | PlanWhy>;
const planSaid = (v: unknown): v is PlanWhy => v === "plan-products" || v === "plan-next" || v === "plan-video";
const said = (v: unknown): v is Why => typeof v === "string" && v !== "close" && v !== "waiting" && !planSaid(v) && v in words.en;
/** What his plan held back, all of it: a new one joins the ones the note still shows (each once) */
export const joinPlan = (now: readonly PlanWhy[], v: unknown): readonly PlanWhy[] => (planSaid(v) && !now.includes(v) ? [...now, v] : now);

export function SaveNotice() {
  const { lang } = usePrefs();
  const plan = usePlan();
  const [why, setWhy] = useState<Why | null>(null);
  /* what his plan held back, in a note of its own: one save can hold back several things, and another reason (a paid
     theme) can come with them */
  const [held, setHeld] = useState<readonly PlanWhy[]>([]);
  /* for "theme-not-bought": the theme, so "Buy it" opens the theme store on it */
  const [theme, setTheme] = useState("");
  /* counts the times it was said: the same reason on a later press comes in again, not on the same one */
  const [times, setTimes] = useState(0);
  const saidAt = useRef(0);
  const shown = useRef(why);
  shown.current = why;
  /* for "not-ready": what the server said this store is missing (serverSync.ts lastNotReady), so the note names it */
  const [reason, setReason] = useState<{ missing: unknown; why: unknown } | null>(null);
  /* changes that could not reach the server yet: said until they have gone (serverSync.ts SAVE_WAITING) */
  const [waiting, setWaiting] = useState(false);

  /* "You were signed out" belongs to the sign-in page: once he signed in and left it (the page he was on opens again
     without loading the whole site, so this stays mounted), it goes */
  const pathname = usePathname() ?? "";
  useEffect(() => {
    if (pathname.startsWith("/signup")) return;
    setWhy((w) => (w === "signed-out" || w === "signed-out-elsewhere" ? null : w));
  }, [pathname]);
  /* ...and it goes as soon as the account is signed in again, here or in another tab of this browser (the page may stay
     where it is: the bar must never outlive the sign-out it is about) */
  const signedOutNote = why === "signed-out" || why === "signed-out-elsewhere";
  useEffect(() => {
    if (!signedOutNote) return;
    /* signed in in this tab, or another tab of this browser just named an account (accounts.ts "bastah-account") */
    const look = (e?: Event) => {
      const named = e instanceof StorageEvent && e.key === "bastah-account" && !!e.newValue;
      if (signedInAs() || named) setWhy((w) => (w === "signed-out" || w === "signed-out-elsewhere" ? null : w));
    };
    window.addEventListener("storage", look);
    window.addEventListener("focus", look);
    return () => {
      window.removeEventListener("storage", look);
      window.removeEventListener("focus", look);
    };
  }, [signedOutNote]);
  /* another account: what was said of the one before's store goes with it (this stays mounted between them) */
  useEffect(
    () =>
      onAccountChange(() => {
        setHeld([]);
        forgetNotSaved();
        setWhy((w) => (w === "signed-out" || w === "signed-out-elsewhere" ? w : null));
      }),
    [],
  );

  useEffect(() => {
    /* this tab was sent to sign in because its session ended (accounts.ts): said once, here */
    try {
      const note = sessionStorage.getItem(SIGNED_OUT_NOTE);
      if (note === "1" || note === SIGNED_OUT_ELSEWHERE) {
        sessionStorage.removeItem(SIGNED_OUT_NOTE);
        setWhy(note === SIGNED_OUT_ELSEWHERE ? "signed-out-elsewhere" : "signed-out");
      }
    } catch {
      /* storage blocked */
    }
    const on = (e: Event) => {
      const d = (e as CustomEvent<unknown>).detail;
      setHeld((now) => joinPlan(now, d));
      if (typeof d === "string") noteShown(d);
      /* a picture tried again on its own never takes the place of what became of his background or design (the same limit) */
      if ((d === "media-day" || d === "media-full") && /^(background-(day|full|later)|design-too-big)$/.test(shown.current ?? "")) return;
      if (said(d)) {
        setWhy(d);
        if (Date.now() - saidAt.current > 900) setTimes((n) => n + 1);
        saidAt.current = Date.now();
        if (d === "not-ready") setReason(lastNotReady());
      }
    };
    /* a paid theme he has not bought was not put on the store (serverSync.ts THEME_NOT_BOUGHT): detail is its id */
    const onTheme = (e: Event) => {
      const d = (e as CustomEvent<unknown>).detail;
      noteShown("theme-not-bought");
      setWhy("theme-not-bought");
      setTheme(typeof d === "string" && /^[a-z][a-z0-9-]{1,30}$/.test(d) ? d : "");
    };
    const wait = (e: Event) => setWaiting((e as CustomEvent<unknown>).detail === true);
    const went = () => setWhy((now) => (now === "background-day" || now === "background-full" || now === "background-later" ? (stillNotSaved().filter(said).pop() ?? null) : now));
    /* saved after all: its note goes, and one it had taken the place of, about something still not saved, is back */
    const right = (e: Event) => {
      const d = (e as CustomEvent<unknown>).detail;
      setHeld((now) => now.filter((x) => x !== d));
      setWhy((now) => (now === d ? (stillNotSaved().filter(said).pop() ?? null) : now));
    };
    window.addEventListener(SAVE_PUT_RIGHT, right);
    window.addEventListener(SAVE_REFUSED, on);
    window.addEventListener(BACKGROUND_WENT, went);
    window.addEventListener(THEME_NOT_BOUGHT, onTheme);
    window.addEventListener(SAVE_WAITING, wait);
    return () => {
      window.removeEventListener(SAVE_PUT_RIGHT, right);
      window.removeEventListener(SAVE_REFUSED, on);
      window.removeEventListener(BACKGROUND_WENT, went);
      window.removeEventListener(THEME_NOT_BOUGHT, onTheme);
      window.removeEventListener(SAVE_WAITING, wait);
    };
  }, []);

  const w = words[lang];
  const planFor = (about: PlanAsk) => (about === "products" ? (plan?.more.products ?? null) : about === "nextOrder" || about === "backgroundVideo" ? (plan?.from[about] ?? null) : null);
  const buy = why === "theme-not-bought" ? `/themes${theme ? `?theme=${theme}` : ""}` : null;
  /* off the sign-in page, "You were signed out" carries the way to sign in, back to this page afterwards */
  const signInTo = signedOutNote && !pathname.startsWith("/signup") && typeof window !== "undefined" ? signInAddress(`${window.location.pathname}${window.location.search}`) : null;
  return (
    <>
      <ToastHost />
      {!why && waiting && (
        <StackToast
          key="waiting"
          tone="warn"
          icon={
            <svg viewBox="0 0 24 24" width={22} height={22} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.01M3 3l18 18" className="tst-line" />
            </svg>
          }
          title={w.waiting}
          closable
          closeLabel={w.close}
          onClose={() => setWaiting(false)}
        />
      )}
      {held.length > 0 && (
        <StackToast
          key="plan"
          role="alert"
          tone="bad"
          version={`${held.join()}:${lang}`}
          title={held.map((h) => {
            const about = PLAN_ASK[h];
            return (
              <span key={h} className="block [&+&]:mt-2">
                {w[h]} <a href={askPlanHref(about, planFor(about))} onClick={() => setHeld([])}>{planLockWords[lang].ask}</a>
              </span>
            );
          })}
          closable
          closeLabel={w.close}
          onClose={() => setHeld([])}
        />
      )}
      {why && (
        <StackToast
          key="refused"
          role="alert"
          tone="bad"
          version={`${why}:${theme}:${lang}:${times}`}
          title={
            <>
              {/* not ready to sell: exactly what this store is missing; the general words when the answer names nothing known */}
              {(why === "not-ready" && reason && notSavedText(lang, reason.missing, reason.why)) || w[why]}
              {why === "no-room" && ` ${noRoomParts(lang, noRoomKeys())}`}
              {buy && (
                <>
                  {" "}
                  <a href={buy} onClick={() => setWhy(null)}>{buyWords[lang]}</a>
                </>
              )}
              {signInTo && (
                <>
                  {" "}
                  <a href={signInTo}>{signInWords[lang]}</a>
                </>
              )}
            </>
          }
          closable
          closeLabel={w.close}
          onClose={() => {
            forgetNotSaved(said);
            setWhy(null);
          }}
        />
      )}
    </>
  );
}
