"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { TWO_STEP_ASK, TWO_STEP_BACK } from "./accounts";
import { DashSkeleton } from "./DashSkeleton";
import { heardAboutPending, onHeardAboutChange } from "./HeardAbout";
import { isStaffPage } from "./diwan/nav";
import { popupSlot, popupSlotChanged, watchStarted } from "./MerchantPopup";
import { merchantCall, onServer } from "./merchantApi";
import { pageTab } from "./pageStorage";
import { LangSwitch, usePrefs } from "./Prefs";
import { BastahLogo } from "./BastahLogo";
import { guideOn } from "./welcomeGuideState";
import "./twoStep.css";

/* Right after signing up or in (accounts.ts marks the tab with TWO_STEP_ASK; signing in with a 2-step code does not), a
   full page over the dashboard asks to turn 2-step sign-in on, before the store setup's steps (owner, 15 Dec 2026: the
   order after signing in is the "How did you hear about us?" pop-up, then this, then the setup steps of /onboarding).
   The merchant picks how to get the code: by email, or by WhatsApp to his phone (only while it can be chosen:
   Diwan's two_step_phone switch and WhatsApp set up, server/twoStep.ts; the server's answer says). Its button opens
   TwoStepSettings on /settings#two-step-start (#two-step-start-phone for the phone), which opens the setup at once, and
   brings him back to the page he was on once it is on (TWO_STEP_BACK). "Not now" (or Esc) hides it for this sign-in
   only: it is back on the next sign-in, until the code is on.

   When it shows. It never lands on top of something the merchant has started:
   - only as a page opens: it takes the tab's pop-up place (popupSlot) at once, before Bastah's pop-ups and the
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
   The page is checked again on every move inside the app and right before it shows. Signed in on Bastah's server only.

   While the server is asked (right after signing in, nothing known yet), the page shows the dashboard's loading look over
   it, decided before the page is painted: the dashboard never shows first only to be swapped for this page seconds later.
   The answer comes (the code is on: the dashboard; off: this page) or LATE passes (the dashboard; asked on the next
   page). */

const words = {
  en: {
    title: "Protect your account with 2-step sign-in",
    /* one short line in place of the long paragraph (owner, 16 Dec 2026) */
    why: "An extra code that keeps your account safe, even if someone knows your password.",
    stepsTitle: "It takes less than a minute:",
    /* the owner's two short steps in place of the three long ones (Bastah-two-step-prompt.md, 16 Dec 2026) */
    steps: ["Choose the way", "Type the code you get the way you chose"],
    how: "Get the code by",
    email: "Email",
    phone: "WhatsApp on my phone",
    yes: "Turn on 2-step sign-in",
    later: "Not now",
  },
  ar: {
    title: "احمِ حسابك بالتحقق بخطوتين",
    why: "رمز إضافي يحمي حسابك، حتى لو عرف أحد كلمة مرورك.",
    stepsTitle: "يستغرق الأمر أقل من دقيقة:",
    steps: ["اختر الطريقة", "اكتب الرمز الذي سيصلك على طريقة الاستلام"],
    how: "استلام الرمز عبر",
    email: "البريد الإلكتروني",
    phone: "واتساب على جوالي",
    yes: "فعّل التحقق بخطوتين",
    later: "ليس الآن",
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
    return pageTab.getItem(TWO_STEP_ASK);
  } catch {
    return null;
  }
};
const setMark = (v: "1" | "off") => {
  try {
    pageTab.setItem(TWO_STEP_ASK, v);
  } catch {
    /* storage blocked */
  }
};
/** Not asked again in this tab (until the next sign-in marks it again) */
const forget = () => {
  try {
    pageTab.removeItem(TWO_STEP_ASK);
  } catch {
    /* storage blocked */
  }
};

/* WhatsApp's own logo (the phone in a speech bubble), unchanged in shape, in its own green #25D366 (owner, 16 Dec 2026:
   the real logo, in the choice and in the message; a third-party logo, so its hex is allowed) */
const WHATSAPP =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z";

/* the owner's picture (twoStep.css): the phone, the message with the code, the Bastah mark and the lock. Copied from
   the spec, attribute names converted only; the message's small WhatsApp icon is the real logo (owner, 16 Dec 2026) */
function Art() {
  return (
    <div className="tv-scene">
      <div className="tv-scene-in">
        <svg className="tv-art" viewBox="0 0 300 216" aria-hidden="true">
          <g className="tv-phone">
            <rect x="63" y="1" width="174" height="260" rx="30" fill="#2A0F45" stroke="#6B4C8E" strokeWidth="2"></rect>
            <rect x="124" y="12" width="52" height="6" rx="3" fill="#6B4C8E"></rect>
          </g>
          <g className="tv-bubble">
            <path d="M86 70 H240 a20 20 0 0 1 20 20 V127 a20 20 0 0 1 -20 20 H72 a6 6 0 0 1 -6 -6 V90 a20 20 0 0 1 20 -20 Z" fill="#000000" fillOpacity="0.28"></path>
            <path d="M86 64 H238 a20 20 0 0 1 20 20 V121 a20 20 0 0 1 -20 20 H72 a6 6 0 0 1 -6 -6 V84 a20 20 0 0 1 20 -20 Z" fill="#FFFFFF"></path>
            <g className="tv-ch tv-ch-email"><g transform="translate(84 76) scale(0.5833)" fill="none" stroke="#6D33D6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path></g></g>
            <g className="tv-ch tv-ch-whatsapp"><g transform="translate(84 76) scale(0.5833)"><path d={WHATSAPP} fill="#25D366"></path></g></g>
            <rect x="105" y="79.5" width="70" height="7" rx="3.5" fill="#E8E4EB"></rect>
            <rect x="180" y="79.5" width="36" height="7" rx="3.5" fill="#E8E4EB"></rect>
          </g>
          <g className="tv-me">
            <circle cx="40" cy="123" r="18" fill="#AE72FF"></circle>
            <path transform="translate(32.60 129.98) scale(0.2115)" d="M9.5 12V-78H22.5V-66H28.5Q33.2 -66 38.35 -65.45Q43.5 -64.9 47.95 -63.15Q52.4 -61.4 55.2 -57.9Q58 -54.4 58 -48.5Q58 -44.2 54.55 -40.05Q51.1 -35.9 44.1 -34.1Q50.7 -33.5 54.35 -31.2Q58 -28.9 59.5 -25.55Q61 -22.2 61 -18.3Q61 -12.6 58.45 -9Q55.9 -5.4 51.6 -3.45Q47.3 -1.5 42.05 -0.75Q36.8 0 31.5 0H22.5V12ZM30 -4Q38.3 -4 42.65 -7.6Q47 -11.2 47 -17.8Q47 -24.7 42.75 -28.15Q38.5 -31.6 30 -31.6H22.5V-5Q23.6 -4.7 25.6 -4.35Q27.6 -4 30 -4ZM22.5 -36.1H30Q34.1 -36.1 37.25 -37.35Q40.4 -38.6 42.2 -41.45Q44 -44.3 44 -49Q44 -54 41.75 -56.8Q39.5 -59.6 35.95 -60.8Q32.4 -62 28.5 -62Q27.4 -62 26.05 -61.9Q24.7 -61.8 22.5 -61.3Z" fill="#1F0433" fillRule="evenodd"></path>
          </g>
          <g className="tv-lock">
            <circle cx="253" cy="61" r="27" fill="#9EEC98"></circle>
            <g transform="translate(240 48) scale(1.0833)" fill="none" stroke="#1F0433" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></g>
          </g>
        </svg>
        <span className="tv-code" dir="ltr" aria-hidden="true">
          {["4", "8", "2", "9", "1", "6"].map((d, k) => (
            <span key={k} style={{ "--tv-k": k } as CSSProperties} className={k === 3 ? "tv-gap" : undefined}>
              {d}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

/* a huge shield with a lock behind the page, in the Lavender tint (decoration only, as «كيف سمعت عن بسطة؟» has its
   megaphone; owner, 16 Dec 2026). It has no direction, so it is not mirrored */
function BigShield() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="rgb(var(--lavender))" strokeWidth="0.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" fill="rgb(var(--lavender-tint))" />
      <rect x="9" y="11" width="6" height="5" rx="1" />
      <path d="M10 11V9a2 2 0 0 1 4 0v2" />
    </svg>
  );
}

/* the spec's motion (Bastah-two-step-prompt.md section 6, ported): the entrance once as the page shows (is-waiting, then
   is-playing for 2.4 s), and the message with its code arriving again when the way changes (is-swapping, 1.3 s). Only
   transform and opacity move; with reduced motion nothing does */
function useTvMotion(root: RefObject<HTMLElement | null>, by: string) {
  const timer = useRef(0);
  /* the way the picture last showed */
  const shown = useRef(by);
  const restart = (cls: string, ms: number) => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("is-playing", "is-swapping");
    void el.getBoundingClientRect();
    el.classList.add(cls);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => el.classList.remove(cls), ms);
  };
  /* before the first paint, so nothing shows before it rises in */
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.add("is-waiting");
    void el.getBoundingClientRect();
    el.classList.remove("is-waiting");
    restart("is-playing", 2400);
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* after React has drawn the new choice (its class list may have been rewritten), the message arrives again */
  useLayoutEffect(() => {
    /* only a real change (not the first draw, nor React drawing it twice in development) */
    if (shown.current === by) return;
    shown.current = by;
    restart("is-swapping", 1300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [by]);
}

/* how long the page takes to fade away once closed (globals.css .two-step-out); it is drawn until then */
const OUT_MS = 160;

export function TwoStepPrompt() {
  const { lang } = usePrefs();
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
  /* «كيف سمعت عن بسطة؟» goes first (HeardAbout.tsx): asked again once it is answered, skipped or not to be asked */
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
    /* (the welcome guide is open: the mark stays, so it is asked on a page that opens after it) */
    if (popupSlot.open || guideOn()) return;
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
        if (gone || !r || r.status >= 500 || r.status === 429 || (r.status === 200 && r.data.on === false)) return;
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
        /* on already (or signed out): nothing to ask in this tab; the server unreachable or busy: asked again on the next page */
        if (r && r.status < 500 && r.status !== 429) forget();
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
      pageTab.setItem(TWO_STEP_BACK, `${window.location.pathname}${window.location.search}`);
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
  }, [show]);

  if (!ready) return null;
  return createPortal(
    <>
    {/* the answer is not in yet: the page's loading look over it (the dashboard's, as the page itself shows it first).
        Marked as one of Bastah's own layers (data-dukkan-popup), so the calm-page check made the moment the answer comes
        (it is still drawn then) does not take it for something the merchant opened: it kept the ask off the first page
        after signing in */}
    {waiting && !show && (
      <div data-two-step-wait data-dukkan-popup className="fixed inset-0 z-[110] overflow-hidden bg-page">
        <DashSkeleton variant={pathname === "/dashboard" ? "home" : "form"} />
      </div>
    )}
    {drawn && (
        /* the whole page, not a pop-up (owner, 16 Dec 2026, as «كيف سمعت عن بسطة؟» is): the Bastah logo at the top, the
           owner's two sides (the form, and the Dark panel with the phone) in the middle, a huge faint shield behind */
        <div
          ref={box}
          data-two-step-prompt
          data-dukkan-popup
          role="dialog"
          aria-modal="true"
          aria-labelledby="two-step-prompt-title"
          aria-describedby="two-step-prompt-why"
          className={`fixed inset-0 z-[110] overflow-y-auto overflow-x-hidden bg-page text-fg ${leaving ? "two-step-out" : "two-step-in"}`}
        >
          <div aria-hidden className="pointer-events-none fixed -bottom-[14vh] -end-[8vw] h-[92vh] w-[92vh] opacity-[0.16]">
            <BigShield />
          </div>
          <div className="relative flex min-h-full flex-col px-5 py-6 sm:px-10">
            <header className="flex items-center justify-between gap-4">
              {/* Bastah's full logo, without its link home: leaving is "Not now" */}
              <BastahLogo height={44} />
              <LangSwitch />
            </header>
            <main data-lang-fade className="m-auto w-full max-w-[960px] py-10">
              <TwoStepPage
                lang={lang}
                phoneOk={phoneOk}
                phone={phone}
                pick={(v) => setBy(v)}
                yes={yes}
                onYes={turnOn}
                onLater={close}
              />
            </main>
          </div>
        </div>
      )}
    </>,
    document.body,
  );
}

/* the page itself: the owner's markup (Bastah-two-step-prompt.md section 4, twoStep.css), attribute names converted, with
   today's logic: the way to get the code is a choice only while the phone can be chosen (otherwise it is email, as the
   drop-down was), its two values are the drop-down's ("email", "phone"), "Turn on" is the link to the settings page,
   "Not now" closes it */
function TwoStepPage({
  lang,
  phoneOk,
  phone,
  pick,
  yes,
  onYes,
  onLater,
}: {
  lang: "ar" | "en";
  phoneOk: boolean;
  phone: boolean;
  pick: (v: "email" | "phone") => void;
  yes: RefObject<HTMLAnchorElement | null>;
  onYes: () => void;
  onLater: () => void;
}) {
  const w = words[lang];
  const root = useRef<HTMLElement>(null);
  useTvMotion(root, phone ? "phone" : "email");
  const choice = (value: "email" | "phone", label: string) => {
    const on = phone === (value === "phone");
    return (
      <label className={`tv-choice${on ? " is-on" : ""}`}>
        <input type="radio" name="two-step-by" value={value} checked={on} onChange={() => pick(value)} />
        {value === "email" ? (
          <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path></svg>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 24 24" className="tv-wa"><path d={WHATSAPP}></path></svg>
        )}
        <span className="tv-name">{label}</span>
        <span className="tv-radio"></span>
      </label>
    );
  };
  return (
    <section ref={root} className={`tv${phone ? " is-whatsapp" : ""}`} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <div className="tv-form">
        <h1 id="two-step-prompt-title" className="tv-title">{w.title}</h1>
        <p id="two-step-prompt-why" className="tv-lead">{w.why}</p>
        {/* how to get the code, only while the phone can be chosen (otherwise it is email) */}
        {phoneOk && (
          <fieldset className="tv-field">
            <legend>{w.how}</legend>
            {choice("email", w.email)}
            {choice("phone", w.phone)}
          </fieldset>
        )}
        <Link ref={yes} className="tv-btn" href={phone ? "/settings#two-step-start-phone" : "/settings#two-step-start"} onClick={onYes}>
          {w.yes}
        </Link>
        <div className="tv-later">
          <button className="tv-skip" type="button" onClick={onLater}>
            {w.later}
          </button>
        </div>
      </div>
      <aside className="tv-panel">
        <Art />
        <div className="tv-how">
          <h2>{w.stepsTitle}</h2>
          <ol>
            {w.steps.map((s, i) => (
              <li key={i}>
                <span className="tv-num">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </section>
  );
}
