"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { pageTab } from "./pageStorage";
import { usePrefs } from "./Prefs";
import { SIGNED_OUT_NOTE, SIGNED_OUT_OTHER_ACCOUNT } from "./accountMarks";
import { onAccountChange } from "./accountChange";
import { signedInAs } from "./demoSandbox";
import { askPlanHref, type PlanAsk } from "./plans";
import { usePlan } from "./planClient";
import { planLockWords } from "./PlanLock";
import { signInAddress } from "./safe";
import { NOTE, type Note, type Told } from "./session";
import { notSavedText } from "./ReadyToSell";
import { StackToast, ToastHost } from "./dash/Toast";

/* What no form can say itself (session.ts tellNote): a picture he saved is gone from the server, a paid theme was not put on
   the store, his plan held something back, why the designer's Save was not kept as it was. And, once, that this tab was
   sent to sign in because its session ended (accountMarks.ts SIGNED_OUT_NOTE; by another device: OtherDeviceScreen.tsx). They
   are toasts in the shared stack (components/dash/Toast.tsx), which stay until closed; this also draws that stack on every
   merchant page (mounted by DemoBoot: the store designer has no dashboard bar). */

export const words = {
  en: {
    "design-too-big": "Your store design was not saved: there is no room for the pictures in it. Your changes are still in the store designer on this device. Remove some of its pictures, then save again.",
    /* saved, but a picture in it is no longer on the server (store/memory.ts) */
    "picture-gone": "A picture you saved is no longer on Bastah, so it won't show. Choose it again, then save.",
    "media-full": "A picture could not be uploaded: your store's space for pictures is full. Remove some pictures to make room.",
    "background-gone": "The page background was not saved: its file is no longer on this device or can't be used. Choose it again in the store designer.",
    "media-day": "A picture could not be uploaded: you've uploaded a lot today. You can upload again tomorrow.",
    /* the design was saved, its new page background not yet (designer/publish.ts picturesReady) */
    "background-day": "Your store keeps the page background it had, because you've uploaded a lot today. The new one is still in the store designer, not saved. Save it there again tomorrow.",
    "background-full": "Your store keeps the page background it had, because its space for pictures is full. The new one is still in the store designer, not saved. Remove some pictures, then save it there again.",
    "background-later": "Your store keeps the page background it had, because the new one could not be uploaded. It is still in the store designer, not saved. Save it there again in a little while.",
    "signed-out": "You were signed out. Sign in again to keep working.",
    "theme-not-bought": "This theme isn't bought yet. Buy it from the Theme store to use it.",
    "not-ready": "Not saved: your store isn't ready to go live yet. Finish what's still missing (the setup steps, a way to pay, or delivery: with your own courier, Bastah approves its proof first, or turn on pickup), then save again.",
    "plan-next": "The next-order code isn't in your plan, so it was saved switched off.",
    "plan-video": "The background video isn't in your plan, so your store keeps the background it had.",
    close: "Close",
  },
  ar: {
    "design-too-big": "لم يُحفظ تصميم متجرك: لا توجد مساحة للصور التي فيه. تعديلاتك ما زالت في مصمّم المتجر على هذا الجهاز. احذف بعض صور التصميم ثم احفظ مرة أخرى.",
    "picture-gone": "إحدى الصور التي حفظتها لم تعد موجودة لدى بسطة، فلن تظهر. اخترها مرة أخرى ثم احفظ.",
    "media-full": "تعذّر رفع إحدى الصور: امتلأت مساحة الصور في متجرك. احذف بعض الصور لتتوفر مساحة.",
    "background-gone": "لم تُحفظ خلفية الصفحة: ملفها لم يعد على هذا الجهاز أو لا يمكن استخدامه. اخترها مرة أخرى في مصمّم المتجر.",
    "media-day": "تعذّر رفع إحدى الصور: رفعت الكثير اليوم. يمكنك الرفع مرة أخرى غدًا.",
    "background-day": "بقيت خلفية صفحة متجرك كما كانت، لأنك رفعت الكثير اليوم. الخلفية الجديدة ما زالت في مصمّم المتجر دون حفظ. احفظها هناك مرة أخرى غدًا.",
    "background-full": "بقيت خلفية صفحة متجرك كما كانت، لأن مساحة الصور في متجرك امتلأت. الخلفية الجديدة ما زالت في مصمّم المتجر دون حفظ. احذف بعض الصور ثم احفظها هناك مرة أخرى.",
    "background-later": "بقيت خلفية صفحة متجرك كما كانت، لأن الخلفية الجديدة لم تُرفع. ما زالت في مصمّم المتجر دون حفظ. احفظها هناك مرة أخرى بعد قليل.",
    "signed-out": "تم تسجيل خروجك. سجّل الدخول مجددًا لمتابعة العمل.",
    "theme-not-bought": "لم تشترِ هذا الثيم بعد. اشترِه من متجر الثيمات لتستخدمه.",
    "not-ready": "لم يُحفظ: متجرك غير جاهز للنشر بعد. أكمل ما ينقصه (خطوات الإعداد، أو طريقة دفع، أو التوصيل: مع مندوبك الخاص توافق بسطة على إثباته أولًا، أو فعّل الاستلام من المتجر)، ثم احفظ مرة أخرى.",
    "plan-next": "كود الطلب القادم ليس ضمن باقتك، فحُفظ متوقفًا.",
    "plan-video": "فيديو الخلفية ليس ضمن باقتك، فبقيت خلفية متجرك كما كانت.",
    close: "إغلاق",
  },
};
/* the button to the theme store, on the theme he has not bought (ThemeStore.tsx ?theme=) */
const buyWords = { en: "Buy it", ar: "اشترِه" };
type PlanWhy = "plan-next" | "plan-video";
/* what his plan held back: the button to ask for the upgrade (components/plans.ts askPlanHref) */
export const PLAN_ASK: Record<PlanWhy, PlanAsk> = { "plan-next": "nextOrder", "plan-video": "backgroundVideo" };
/* the button to sign in, on "You were signed out" when it shows anywhere but the sign-in page */
const signInWords = { en: "Sign in", ar: "تسجيل الدخول" };

type Why = Exclude<Note, "design-saved"> | "signed-out";
type Said = Omit<Told, "what"> & { what: Why | "design-saved" };
export type Shown = Omit<Told, "what" | "since"> & { what: Why; at: number; times: number };
const isPlan = (x: Why): x is PlanWhy => x === "plan-next" || x === "plan-video";
const top = (notes: readonly Shown[]) => notes.filter((x) => !isPlan(x.what)).at(-1);
/* these stay when his design is saved: they are not about it */
const NOT_DESIGN: readonly Why[] = ["picture-gone", "plan-next", "signed-out"];

/** The notes once something more was said, the newest last. `at`: when. Said again on a later press, it comes in again. */
export function notesAfter(now: readonly Shown[], { what, since, ...about }: Said, at: number): readonly Shown[] {
  if (what === "design-saved") return now.filter((x) => NOT_DESIGN.includes(x.what) || (since !== undefined && x.at >= since));
  /* a picture tried again on its own never takes the place of what became of his background or design (the same limit) */
  if ((what === "media-day" || what === "media-full") && /^(background-(day|full|later)|design-too-big)$/.test(top(now)?.what ?? "")) return now;
  const before = now.find((x) => x.what === what);
  return [...now.filter((x) => x !== before), { ...about, what, at, times: before ? before.times + (at - before.at > 900 ? 1 : 0) : 0 }];
}

export function SaveNotice() {
  const { lang } = usePrefs();
  const plan = usePlan();
  const [notes, setNotes] = useState<readonly Shown[]>([]);
  /* one at a time is shown, the newest; what his plan held back in a note of its own: one save can hold back several
     things, and another reason (a paid theme) can come with them */
  const note = top(notes);
  const held = notes.map((x) => x.what).filter(isPlan);
  const drop = (gone: (x: Why) => boolean) => setNotes((l) => (l.some((x) => gone(x.what)) ? l.filter((x) => !gone(x.what)) : l));

  /* "You were signed out" belongs to the sign-in page: once he signed in and left it (the page he was on opens again
     without loading the whole site, so this stays mounted), it goes */
  const pathname = usePathname() ?? "";
  useEffect(() => {
    if (!pathname.startsWith("/signup")) drop((x) => x === "signed-out");
  }, [pathname]);
  /* ...and it goes as soon as the account is signed in again, here or in another tab of this browser (the page may stay
     where it is: the bar must never outlive the sign-out it is about) */
  const signedOutNote = note?.what === "signed-out";
  /* another account was signed in in another tab: it is there from the start, and the note is why this tab left */
  const overIt = useRef(false);
  useEffect(() => {
    if (!signedOutNote) return;
    /* signed in in this tab, or another tab of this browser just named an account (accounts.ts "bastah-account") */
    const look = (e?: Event) => {
      const named = e instanceof StorageEvent && e.key === "bastah-account" && !!e.newValue;
      if ((signedInAs() && !overIt.current) || named) drop((x) => x === "signed-out");
    };
    window.addEventListener("storage", look);
    window.addEventListener("focus", look);
    return () => {
      window.removeEventListener("storage", look);
      window.removeEventListener("focus", look);
    };
  }, [signedOutNote]);
  /* another account: what was said of the one before's store goes with it (this stays mounted between them) */
  useEffect(() => onAccountChange(() => drop((x) => x !== "signed-out")), []);

  useEffect(() => {
    const say = (told: Said) => setNotes((l) => notesAfter(l, told, Date.now()));
    /* this tab was sent to sign in because its session ended (accounts.ts): said once, here */
    try {
      const why = pageTab.getItem(SIGNED_OUT_NOTE);
      if (why === "1" || why === SIGNED_OUT_OTHER_ACCOUNT) {
        overIt.current = why === SIGNED_OUT_OTHER_ACCOUNT;
        pageTab.removeItem(SIGNED_OUT_NOTE);
        say({ what: "signed-out" });
      }
    } catch {
      /* storage blocked */
    }
    const on = (e: Event) => say((e as CustomEvent<Told>).detail);
    window.addEventListener(NOTE, on);
    return () => window.removeEventListener(NOTE, on);
  }, []);

  const w = words[lang];
  const planFor = (about: PlanAsk) => (about === "products" ? (plan?.more.products ?? null) : about === "nextOrder" || about === "backgroundVideo" ? (plan?.from[about] ?? null) : null);
  const buy = note?.what === "theme-not-bought" ? `/themes${note.theme ? `?theme=${encodeURIComponent(note.theme)}` : ""}` : null;
  /* off the sign-in page, "You were signed out" carries the way to sign in, back to this page afterwards */
  const signInTo = signedOutNote && !pathname.startsWith("/signup") && typeof window !== "undefined" ? signInAddress(`${window.location.pathname}${window.location.search}`) : null;
  return (
    <>
      <ToastHost />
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
                {w[h]} <a href={askPlanHref(about, planFor(about))} onClick={() => drop(isPlan)}>{planLockWords[lang].ask}</a>
              </span>
            );
          })}
          closable
          closeLabel={w.close}
          onClose={() => drop(isPlan)}
        />
      )}
      {note && (
        <StackToast
          key="refused"
          role="alert"
          tone="bad"
          version={`${note.what}:${note.theme ?? ""}:${lang}:${note.times}`}
          title={
            <>
              {/* not ready to sell: exactly what this store is missing; the general words when the answer names nothing known */}
              {(note.what === "not-ready" && notSavedText(lang, note.missing, note.why)) || w[note.what]}
              {buy && (
                <>
                  {" "}
                  <a href={buy} onClick={() => drop((x) => x === note.what)}>{buyWords[lang]}</a>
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
          onClose={() => drop((x) => !isPlan(x))}
        />
      )}
    </>
  );
}
