"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TWO_STEP_ASK, TWO_STEP_BACK } from "./accounts";
import { brandName } from "./content";
import { DashSkeleton } from "./DashSkeleton";
import { heardAboutPending, onHeardAboutChange } from "./HeardAbout";
import { Select } from "./dash/Select";
import { isStaffPage } from "./diwan/nav";
import { popupSlot, popupSlotChanged, watchStarted } from "./MerchantPopup";
import { merchantCall, onServer } from "./merchantApi";
import { LangSwitch, usePrefs } from "./Prefs";
import { DukkanMark } from "./DukkanMark";

/* Right after signing up or in (accounts.ts marks the tab with TWO_STEP_ASK; signing in with a 2-step code does not), a
   full page over the dashboard asks to turn 2-step sign-in on, before the store setup's steps (owner, 15 Dec 2026: the
   order after signing in is the "How did you hear about us?" pop-up, then this, then the setup steps of /onboarding).
   The merchant picks how to get the code: by email, or by WhatsApp to his phone (only while it can be chosen:
   Diwan's two_step_phone switch and WhatsApp set up, server/twoStep.ts; the server's answer says). Its button opens
   TwoStepSettings on /settings#two-step-start (#two-step-start-phone for the phone), which opens the setup at once, and
   brings him back to the page he was on once it is on (TWO_STEP_BACK). "Not now" (or Esc) hides it for this sign-in
   only: it is back on the next sign-in, until the code is on.

   When it shows. It never lands on top of something the merchant has started:
   - only as a page opens: it takes the tab's pop-up place (popupSlot) at once, before Dukkan's pop-ups and the
     rejected-document one, and asks the server whether the code is on;
   - the answer is in and nothing was touched yet (no click, key or typing, no dialog, drawer or checkout open, nothing
     focused to type in: MerchantPopup.tsx watchStarted / pageIsCalm, the rule every pop-up follows) and it came
     within LATE: it shows;
   - otherwise it waits for the next page that opens. The answer is kept for this tab ("off"), so there it shows the
     moment the page opens, with no wait; the place stays taken on the page it gave up, so no other pop-up drops on a
     merchant who is busy there either;
   - right after signing up too, on the setup page (/onboarding) the new account lands on: before its steps, as the
     page opens, so it never covers a step already started;
   - never on the settings page (visiting it makes the next page ask the server again, the code may be on now), never
     in the designer, the platform tour, staff pages or a store's public pages (they do not draw the dashboard bar).
   The page is checked again on every move inside the app and right before it shows. Signed in on Dukkan's server only.

   While the server is asked (right after signing in, nothing known yet), the page shows the dashboard's loading look over
   it, decided before the page is painted: the dashboard never shows first only to be swapped for this page seconds later.
   The answer comes (the code is on: the dashboard; off: this page) or LATE passes (the dashboard; asked on the next
   page). */

const words = {
  en: {
    title: "Protect your account with 2-step sign-in",
    why: "Every time you sign in, we'll also email you a 6-digit code. Someone who learns your password still can't get in without it.",
    stepsTitle: "It takes less than a minute:",
    steps: [
      "Choose how to get the code: by email (WhatsApp is coming soon).",
      "Type your password to turn it on, and you're done.",
      "From then on, each sign-in also asks for a 6-digit code we email you.",
    ],
    /* while the phone can be chosen (WhatsApp, no longer "coming soon", as the second way) */
    whyPhone: "Every time you sign in, we'll also send you a 6-digit code, by email or on WhatsApp. Someone who learns your password still can't get in without it.",
    stepsPhone: [
      "Choose how to get the code: by email or on WhatsApp on your phone.",
      "Type your password to turn it on (for your phone, first the code we send you on WhatsApp), and you're done.",
      "From then on, each sign-in also asks for a 6-digit code we send you.",
    ],
    how: "Get the code by",
    email: "Email",
    phone: "WhatsApp on my phone",
    yes: "Turn on 2-step sign-in",
    later: "Not now",
    remind: "We'll remind you the next time you sign in.",
  },
  ar: {
    title: "احمِ حسابك بالتحقق بخطوتين",
    why: "في كل مرة تسجّل فيها الدخول سنرسل إلى بريدك أيضًا رمزًا من 6 أرقام. فمن يعرف كلمة مرورك لن يستطيع الدخول بدونه.",
    stepsTitle: "يستغرق الأمر أقل من دقيقة:",
    steps: [
      "اختر طريقة استلام الرمز: عبر البريد الإلكتروني (واتساب قريبًا).",
      "اكتب كلمة المرور لتفعيله، وانتهى.",
      "بعدها يطلب كل تسجيل دخول أيضًا رمزًا من 6 أرقام نرسله إلى بريدك.",
    ],
    whyPhone: "في كل مرة تسجّل فيها الدخول سنرسل إليك أيضًا رمزًا من 6 أرقام، عبر البريد الإلكتروني أو واتساب. فمن يعرف كلمة مرورك لن يستطيع الدخول بدونه.",
    stepsPhone: [
      "اختر طريقة استلام الرمز: عبر البريد الإلكتروني أو واتساب على جوالك.",
      "اكتب كلمة المرور لتفعيله (وللجوال، قبلها الرمز الذي نرسله إليه عبر واتساب)، وانتهى.",
      "بعدها يطلب كل تسجيل دخول أيضًا رمزًا من 6 أرقام نرسله إليك.",
    ],
    how: "استلام الرمز عبر",
    email: "البريد الإلكتروني",
    phone: "واتساب على جوالي",
    yes: "فعّل التحقق بخطوتين",
    later: "ليس الآن",
    remind: "سنذكّرك عند تسجيل دخولك القادم.",
  },
};

/* the server's answer later than this after the page opened: it waits for the next page instead of showing late */
const LATE = 6000;
/* pages it never shows on (the settings page has the setup itself; the designer is work in progress). The setup page
   (/onboarding) is not one of them: the ask comes before its steps. */
const NOT_ON = ["/settings", "/design", "/demo"];
const notOn = (path: string) => NOT_ON.some((p) => path === p || path.startsWith(`${p}/`));
/* whether it may ask on this page now; when not, the ask stays for a later page */
const mayAsk = (path: string) => !notOn(path);

/* the tab's mark: "1" asked after signing in, the server not asked yet; "off" the server said the code is off */
const readMark = () => {
  try {
    return sessionStorage.getItem(TWO_STEP_ASK);
  } catch {
    return null;
  }
};
const setMark = (v: "1" | "off") => {
  try {
    sessionStorage.setItem(TWO_STEP_ASK, v);
  } catch {
    /* storage blocked */
  }
};
/** Not asked again in this tab (until the next sign-in marks it again) */
const forget = () => {
  try {
    sessionStorage.removeItem(TWO_STEP_ASK);
  } catch {
    /* storage blocked */
  }
};

/* the brand mark as on the sign-in page (Nav.tsx Logo), without its link home: leaving is "Not now" */
function Mark({ lang }: { lang: "en" | "ar" }) {
  return (
    <span className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-fg">
      <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary text-white">
        <DukkanMark />
      </span>
      {brandName(lang)}
    </span>
  );
}

/* how long the page takes to fade away once closed (globals.css .two-step-out); it is drawn until then */
const OUT_MS = 160;

export function TwoStepPrompt() {
  const { lang } = usePrefs();
  const w = words[lang];
  /* drawn into the page only on a page that may ask (so the portal is not there on every page) */
  const [ready, setReady] = useState(false);
  const [show, setShow] = useState(false);
  /* the server is being asked whether the code is on: the loading look covers the page until the answer (or LATE) */
  const [waiting, setWaiting] = useState(false);
  /* the phone can be chosen (the server's answer), and the way picked */
  const [phoneOk, setPhoneOk] = useState(false);
  const [by, setBy] = useState<"email" | "phone">("email");
  const phone = phoneOk && by === "phone";
  /* drawn: shown, or fading away after it closed (CSS in globals.css: .two-step-in / .two-step-rise / .two-step-out) */
  const [drawn, setDrawn] = useState(false);
  if (show && !drawn) setDrawn(true);
  const leaving = drawn && !show;
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setDrawn(false), OUT_MS);
    return () => window.clearTimeout(t);
  }, [leaving]);
  const box = useRef<HTMLDivElement>(null);
  const yes = useRef<HTMLAnchorElement>(null);
  /* whether this one holds the tab's pop-up place (read when the page goes away, after the state may have moved on) */
  const holds = useRef({ on: false });
  /* the page the app is on, checked again on every move inside the app (the bar may stay drawn across a move) */
  const pathname = usePathname();
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);
  /* «كيف سمعت عن دكان؟» goes first (HeardAbout.tsx): asked again once it is answered, skipped or not to be asked */
  const [heardGate, setHeardGate] = useState(0);
  useEffect(() => onHeardAboutChange(() => setHeardGate((n) => n + 1)), []);

  /* a layout effect: whether the page waits for the answer is known before it is painted */
  useLayoutEffect(() => {
    const path = pathname || window.location.pathname;
    if (!onServer() || isStaffPage(path, window.location.search)) return;
    const mark = readMark();
    if (notOn(path)) {
      /* the code may be turned on here: the next page asks the server again instead of trusting "off" */
      if (path.startsWith("/settings") && mark === "off") setMark("1");
      return;
    }
    if (mark !== "1" && mark !== "off") return;
    if (!mayAsk(path)) return;
    if (heardAboutPending()) return;
    if (popupSlot.open) return;
    popupSlot.open = true;
    const h = holds.current;
    h.on = true;
    setReady(true);
    let gone = false;
    let decided = false;
    const opened = Date.now();
    /* the end of the loading look when the answer is late */
    let late = 0;

    /* anything the merchant starts on this page before the answer is in (MerchantPopup.tsx: the same rule for every
       pop-up) */
    const watch = watchStarted();
    const unwatch = watch.stop;

    const giveBack = () => {
      if (!h.on) return;
      h.on = false;
      popupSlot.open = false;
      popupSlotChanged();
    };
    /* the code is off: shown now if the page is calm, else on the next page that opens (the place stays taken here) */
    const offNow = () => {
      if (decided) return;
      decided = true;
      setWaiting(false);
      const busy = watch.busy();
      unwatch();
      /* checked again right before it shows: the app may have moved to a page it never shows on meanwhile */
      const stillHere = here.current === path && window.location.pathname === path && mayAsk(path);
      if (!busy && stillHere && Date.now() - opened <= LATE) return setShow(true);
      setMark("off");
      if (!stillHere) giveBack();
    };

    if (mark === "off") {
      /* known from an earlier page: shown as this page opens, no waiting for the server */
      offNow();
      /* still checked: turned on meanwhile (another tab), or signed out: closed and not asked again */
      void merchantCall("/api/auth/totp/setup", "GET").then((r) => {
        if (!gone && r?.status === 200) setPhoneOk(r.data.phone === true);
        if (gone || !r || r.status >= 500 || (r.status === 200 && r.data.on === false)) return;
        forget();
        setShow(false);
        giveBack();
      });
    } else {
      /* nothing known yet: the loading look until the answer, never the dashboard first */
      setWaiting(true);
      late = window.setTimeout(() => setWaiting(false), LATE);
      void merchantCall("/api/auth/totp/setup", "GET").then((r) => {
        window.clearTimeout(late);
        if (gone) return;
        if (r?.status === 200) setPhoneOk(r.data.phone === true);
        if (r?.status === 200 && r.data.on === false) return offNow();
        setWaiting(false);
        unwatch();
        /* on already (or signed out): nothing to ask in this tab; the server unreachable: asked again on the next page */
        if (r && r.status < 500) forget();
        giveBack();
      });
    }
    return () => {
      gone = true;
      window.clearTimeout(late);
      unwatch();
      /* leaving the page frees the tab for the next one (the others on the next page ask for it themselves); not answered
         yet, it is asked on that page (the mark stays) */
      if (h.on) popupSlot.open = false;
      h.on = false;
      setShow(false);
      setWaiting(false);
    };
  }, [pathname, heardGate]);

  /* "Turn on": the settings page sets it up, then brings him back here (TwoStepSettings.tsx) */
  const turnOn = () => {
    try {
      sessionStorage.setItem(TWO_STEP_BACK, `${window.location.pathname}${window.location.search}`);
    } catch {
      /* storage blocked: he stays on the settings page */
    }
    close();
  };

  /* "Not now" and "Turn on" both end it for this sign-in; the place is free for the next pop-up */
  const close = () => {
    forget();
    setShow(false);
    if (holds.current.on) {
      holds.current.on = false;
      popupSlot.open = false;
      popupSlotChanged();
    }
  };

  /* while it is open: Esc is "Not now", Tab stays inside it, the page under it does not scroll, and the focus comes back */
  useEffect(() => {
    if (!show) return;
    const before = document.activeElement as HTMLElement | null;
    const focusables = () => Array.from(box.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? []);
    (yes.current ?? focusables()[0])?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        return close();
      }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !box.current?.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !box.current?.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  if (!ready) return null;
  return createPortal(
    <>
    {/* the answer is not in yet: the page's loading look over it (the dashboard's, as the page itself shows it first).
        Marked as one of Dukkan's own layers (data-dukkan-popup), so the calm-page check made the moment the answer comes
        (it is still drawn then) does not take it for something the merchant opened: it kept the ask off the first page
        after signing in */}
    {waiting && !show && (
      <div data-two-step-wait data-dukkan-popup className="fixed inset-0 z-[110] overflow-hidden bg-page">
        <DashSkeleton variant={pathname === "/dashboard" ? "home" : "form"} />
      </div>
    )}
    {drawn && (
        <div
          ref={box}
          data-two-step-prompt
          data-dukkan-popup
          role="dialog"
          aria-modal="true"
          aria-labelledby="two-step-prompt-title"
          aria-describedby="two-step-prompt-why"
          className={`dash fixed inset-0 z-[110] flex flex-col overflow-y-auto bg-page text-fg ${leaving ? "two-step-out" : "two-step-in"}`}
        >
          <header className="flex items-center justify-between px-6 py-6 sm:px-10">
            <Mark lang={lang} />
            <div className="flex items-center gap-2">
              <LangSwitch />
            </div>
          </header>

          <main
            data-lang-fade
            className="two-step-rise mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-16 pt-4 sm:px-0"
          >
            <h1 id="two-step-prompt-title" className="text-3xl font-extrabold leading-tight tracking-tight">
              {w.title}
            </h1>
            <p id="two-step-prompt-why" className="mt-4 text-base leading-relaxed text-muted">
              {phoneOk ? w.whyPhone : w.why}
            </p>

            <p className="mt-10 text-sm font-semibold">{w.stepsTitle}</p>
            <ol className="mt-3 border-t border-fg/10">
              {(phoneOk ? w.stepsPhone : w.steps).map((s, i) => (
                <li key={i} className="flex items-start gap-4 border-b border-fg/10 py-4">
                  <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-fg/20 text-sm font-semibold tabular-nums">
                    {i + 1}
                  </span>
                  <span className="pt-0.5 text-sm leading-relaxed">{s}</span>
                </li>
              ))}
            </ol>

            {/* how to get the code, only while the phone can be chosen (otherwise it is email) */}
            {phoneOk && (
              <div className="mt-8">
                <span id="two-step-prompt-how" className="mb-1.5 block text-xs font-semibold text-muted">
                  {w.how}
                </span>
                <Select
                  aria-labelledby="two-step-prompt-how"
                  value={by}
                  onChange={(v) => setBy(v === "phone" ? "phone" : "email")}
                  options={[
                    { value: "email", label: w.email },
                    { value: "phone", label: w.phone },
                  ]}
                  className="w-full"
                />
              </div>
            )}

            <Link
              ref={yes}
              href={phone ? "/settings#two-step-start-phone" : "/settings#two-step-start"}
              onClick={turnOn}
              className={`${phoneOk ? "mt-6" : "mt-10"} flex h-12 w-full items-center justify-center rounded-xl bg-ink px-5 text-sm font-semibold text-onink transition hover:-translate-y-0.5 hover:bg-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-page motion-reduce:hover:translate-y-0`}
            >
              {w.yes}
            </Link>
            <button
              type="button"
              onClick={close}
              className="mt-3 h-12 w-full rounded-xl text-sm font-semibold text-muted transition hover:bg-soft hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {w.later}
            </button>
            <p className="mt-3 text-center text-xs text-muted">{w.remind}</p>
          </main>
        </div>
      )}
    </>,
    document.body,
  );
}
